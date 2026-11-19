"""Lớp đọc dữ liệu on-chain.

Backend chỉ ĐỌC contract (miễn phí), không bao giờ gửi giao dịch.
- RpcChain: đọc CommitmentPool thật trên Fuji qua web3.py.
- MockChain: dữ liệu giả trong bộ nhớ, dùng khi chưa có contract và trong test.
Hai lớp có cùng giao diện, nên phần còn lại của backend không cần biết đang dùng lớp nào.
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

from eth_utils import to_checksum_address

from app.config import Settings
from app.services.pool_abi import EVENT_VIEW_COMPONENTS, load_pool_abi

# Thứ tự giá trị enum phải giống ICommitmentPool.sol.
NO_SHOW_RULES = ("EVENT_FUND", "ATTENDEE_SPLIT")
EVENT_STATUSES = ("OPEN", "FINALIZED", "CANCELLED")
TICKET_STATUSES = ("NONE", "REGISTERED", "CHECKED_IN", "CANCEL_REFUNDED")

ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"


class ChainError(RuntimeError):
    """Không đọc được blockchain (RPC lỗi, hết thời gian chờ, ABI không khớp...)."""


@dataclass(frozen=True)
class OnchainEvent:
    event_id: int
    organizer: str
    registration_deadline: int
    start_time: int
    end_time: int
    check_in_start: int
    check_in_end: int
    qr_ttl_seconds: int
    capacity: int
    deposit_amount: int
    no_show_rule: str
    fund_wallet: str
    check_in_signer: str
    status: str
    registered_count: int
    checked_in_count: int
    claimed_count: int
    no_show_pool: int
    share_per_attendee: int


@dataclass(frozen=True)
class Ticket:
    status: str
    claimed: bool


def _enum(values: tuple[str, ...], raw: int, name: str) -> str:
    try:
        return values[int(raw)]
    except (IndexError, ValueError) as exc:
        raise ChainError(f"Giá trị {name}={raw!r} không có trong enum đã thống nhất") from exc


def event_from_view(event_id: int, view: dict[str, Any]) -> OnchainEvent:
    """Đổi struct EventView (tên trường Solidity) sang OnchainEvent."""
    expected = [c["name"] for c in EVENT_VIEW_COMPONENTS]
    missing = [name for name in expected if name not in view]
    if missing:
        raise ChainError(
            "ABI của CommitmentPool không khớp giao diện đã thống nhất: getEvent thiếu trường " + ", ".join(missing)
        )
    return OnchainEvent(
        event_id=event_id,
        organizer=to_checksum_address(view["organizer"]),
        registration_deadline=int(view["registrationDeadline"]),
        start_time=int(view["startTime"]),
        end_time=int(view["endTime"]),
        check_in_start=int(view["checkInStart"]),
        check_in_end=int(view["checkInEnd"]),
        qr_ttl_seconds=int(view["qrTtlSeconds"]),
        capacity=int(view["capacity"]),
        deposit_amount=int(view["depositAmount"]),
        no_show_rule=_enum(NO_SHOW_RULES, view["noShowRule"], "noShowRule"),
        fund_wallet=to_checksum_address(view["fundWallet"]),
        check_in_signer=to_checksum_address(view["checkInSigner"]),
        status=_enum(EVENT_STATUSES, view["status"], "status"),
        registered_count=int(view["registeredCount"]),
        checked_in_count=int(view["checkedInCount"]),
        claimed_count=int(view["claimedCount"]),
        no_show_pool=int(view["noShowPool"]),
        share_per_attendee=int(view["sharePerAttendee"]),
    )


class ChainReader:
    """Giao diện chung. Mọi địa chỉ trả về đều ở dạng checksum."""

    mode = "abstract"

    def block_time(self) -> int:
        raise NotImplementedError

    def event_count(self) -> int:
        raise NotImplementedError

    def get_event(self, event_id: int) -> OnchainEvent | None:
        raise NotImplementedError

    def ticket_of(self, event_id: int, attendee: str) -> Ticket:
        raise NotImplementedError

    def is_organizer(self, account: str) -> bool:
        raise NotImplementedError

    def owner(self) -> str:
        raise NotImplementedError

    def attendees(self, event_id: int) -> list[str]:
        raise NotImplementedError

    def list_events(self) -> list[OnchainEvent]:
        events = []
        for event_id in range(1, self.event_count() + 1):
            event = self.get_event(event_id)
            if event is not None:
                events.append(event)
        return events


# ---------------------------------------------------------------------------
#  Đọc contract thật
# ---------------------------------------------------------------------------


class _TtlCache:
    def __init__(self, ttl: float) -> None:
        self.ttl = ttl
        self._data: dict[Any, tuple[float, Any]] = {}
        self._lock = threading.Lock()

    def get(self, key: Any, loader: Callable[[], Any]) -> Any:
        now = time.monotonic()
        with self._lock:
            hit = self._data.get(key)
            if hit and now - hit[0] < self.ttl:
                return hit[1]
        value = loader()
        with self._lock:
            self._data[key] = (now, value)
        return value

    def forget(self, key: Any) -> None:
        with self._lock:
            self._data.pop(key, None)


class RpcChain(ChainReader):
    mode = "rpc"

    def __init__(self, settings: Settings, provider: Any = None) -> None:
        from web3 import Web3
        from web3.middleware import ExtraDataToPOAMiddleware

        if settings.pool_address is None:
            raise ChainError("Chưa có địa chỉ CommitmentPool")
        w3 = Web3(provider or Web3.HTTPProvider(settings.rpc_url, request_kwargs={"timeout": 10}))
        # Block của Avalanche C-Chain có extraData dài hơn 32 byte; middleware này để web3.py không báo lỗi.
        w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)
        self.w3 = w3
        abi, self.abi_source = load_pool_abi(settings.pool_abi_file)
        self.pool = w3.eth.contract(address=settings.pool_address, abi=abi, decode_tuples=True)
        self._cache = _TtlCache(settings.chain_cache_seconds)

    def _call(self, fn_name: str, *args: Any) -> Any:
        try:
            fn = getattr(self.pool.functions, fn_name)
        except Exception as exc:  # noqa: BLE001 - ABI thật thiếu hàm (web3 báo ABIFunctionNotFound)
            raise ChainError(f"ABI của CommitmentPool không có hàm {fn_name}()") from exc
        try:
            return fn(*args).call()
        except ChainError:
            raise
        except Exception as exc:  # noqa: BLE001 - mọi lỗi RPC/ABI đều quy về ChainError
            raise ChainError(f"Gọi {fn_name}() thất bại: {type(exc).__name__}: {exc}") from exc

    def block_time(self) -> int:
        def load() -> int:
            try:
                return int(self.w3.eth.get_block("latest")["timestamp"])
            except Exception as exc:  # noqa: BLE001
                raise ChainError(f"Không đọc được block mới nhất: {type(exc).__name__}: {exc}") from exc

        return self._cache.get("block_time", load)

    def chain_id(self) -> int:
        try:
            return int(self.w3.eth.chain_id)
        except Exception as exc:  # noqa: BLE001
            raise ChainError(f"Không đọc được chainId: {exc}") from exc

    def event_count(self) -> int:
        return self._cache.get("event_count", lambda: int(self._call("eventCount")))

    def get_event(self, event_id: int) -> OnchainEvent | None:
        if event_id < 1:
            return None
        if event_id > self.event_count():
            # Sự kiện có thể vừa được tạo (frontend gửi metadata ngay sau createEvent):
            # đọc lại eventCount thay vì tin số đã lưu tạm.
            self._cache.forget("event_count")
            if event_id > self.event_count():
                return None

        def load() -> OnchainEvent:
            raw = self._call("getEvent", event_id)
            view = raw._asdict() if hasattr(raw, "_asdict") else None
            if view is None:
                # ABI không có tên trường: ghép theo thứ tự đã thống nhất.
                view = dict(zip((c["name"] for c in EVENT_VIEW_COMPONENTS), raw))
            return event_from_view(event_id, view)

        return self._cache.get(("event", event_id), load)

    def ticket_of(self, event_id: int, attendee: str) -> Ticket:
        status, claimed = self._call("ticketOf", event_id, to_checksum_address(attendee))
        return Ticket(status=_enum(TICKET_STATUSES, status, "ticket status"), claimed=bool(claimed))

    def is_organizer(self, account: str) -> bool:
        return bool(self._call("isOrganizer", to_checksum_address(account)))

    def owner(self) -> str:
        return to_checksum_address(self._cache.get("owner", lambda: self._call("owner")))

    def attendees(self, event_id: int) -> list[str]:
        return [to_checksum_address(a) for a in self._call("getAttendees", event_id)]

    def hash_check_in(self, event_id: int, attendee: str, nonce: int, deadline: int) -> bytes:
        return bytes(self._call("hashCheckIn", event_id, to_checksum_address(attendee), nonce, deadline))

    def has_code(self, address: str) -> bool:
        try:
            return len(self.w3.eth.get_code(to_checksum_address(address))) > 0
        except Exception as exc:  # noqa: BLE001
            raise ChainError(f"Không đọc được code tại {address}: {exc}") from exc


# ---------------------------------------------------------------------------
#  Dữ liệu giả (chưa có contract, hoặc để test)
# ---------------------------------------------------------------------------


class MockChain(ChainReader):
    """Mô phỏng các hàm view của CommitmentPool trong bộ nhớ. KHÔNG phải dữ liệu on-chain."""

    mode = "mock"

    def __init__(self, *, owner: str, clock: Callable[[], float] = time.time) -> None:
        self._clock = clock
        self.time_offset = 0
        self._owner = to_checksum_address(owner)
        self._events: dict[int, OnchainEvent] = {}
        self._tickets: dict[tuple[int, str], Ticket] = {}
        self._attendees: dict[int, list[str]] = {}
        self._organizers: set[str] = set()
        self._lock = threading.Lock()

    # --- giao diện đọc ---
    def block_time(self) -> int:
        return int(self._clock()) + self.time_offset

    def event_count(self) -> int:
        return len(self._events)

    def get_event(self, event_id: int) -> OnchainEvent | None:
        return self._events.get(event_id)

    def ticket_of(self, event_id: int, attendee: str) -> Ticket:
        return self._tickets.get((event_id, attendee.lower()), Ticket("NONE", False))

    def is_organizer(self, account: str) -> bool:
        return account.lower() in self._organizers

    def owner(self) -> str:
        return self._owner

    def attendees(self, event_id: int) -> list[str]:
        return list(self._attendees.get(event_id, []))

    # --- hàm dựng dữ liệu giả ---
    def set_organizer(self, account: str, approved: bool = True) -> None:
        (self._organizers.add if approved else self._organizers.discard)(account.lower())

    def add_event(self, **fields: Any) -> int:
        with self._lock:
            event_id = len(self._events) + 1
            base = dict(
                event_id=event_id,
                registered_count=0,
                checked_in_count=0,
                claimed_count=0,
                no_show_pool=0,
                share_per_attendee=0,
                status="OPEN",
                no_show_rule="ATTENDEE_SPLIT",
            )
            base.update(fields)
            for key in ("organizer", "fund_wallet", "check_in_signer"):
                base[key] = to_checksum_address(base[key])
            self._events[event_id] = OnchainEvent(**base)
            return event_id

    def update_event(self, event_id: int, **fields: Any) -> None:
        self._events[event_id] = replace(self._events[event_id], **fields)

    def set_ticket(self, event_id: int, attendee: str, status: str, claimed: bool = False) -> None:
        if status not in TICKET_STATUSES:
            raise ValueError(status)
        key = (event_id, attendee.lower())
        previous = self._tickets.get(key)
        self._tickets[key] = Ticket(status, claimed)
        if previous is None and status != "NONE":
            self._attendees.setdefault(event_id, []).append(to_checksum_address(attendee))
        event = self._events[event_id]
        tickets = [t for (eid, _), t in self._tickets.items() if eid == event_id]
        self._events[event_id] = replace(
            event,
            registered_count=sum(t.status != "NONE" for t in tickets),
            checked_in_count=sum(t.status == "CHECKED_IN" for t in tickets),
            claimed_count=sum(t.claimed for t in tickets),
        )
