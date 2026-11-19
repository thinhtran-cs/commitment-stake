"""ABI dự phòng của CommitmentPool, chỉ gồm các hàm view mà backend cần đọc.

Viết theo giao diện đã thống nhất (shared/interfaces/ICommitmentPool.sol, PLAN mục 4.2).
Khi Như đưa ABI thật vào shared/abi/CommitmentPool.json, backend dùng ABI thật;
file này chỉ dùng khi chưa có. Hai bản phải khớp tên hàm, kiểu tham số và tên trường.
"""

from __future__ import annotations

import json
from pathlib import Path


def _fn(name: str, inputs: list[dict], outputs: list[dict]) -> dict:
    return {"type": "function", "name": name, "stateMutability": "view", "inputs": inputs, "outputs": outputs}


def _p(name: str, type_: str, internal: str | None = None, components: list[dict] | None = None) -> dict:
    item = {"name": name, "type": type_, "internalType": internal or type_}
    if components is not None:
        item["components"] = components
    return item


# Thứ tự trường phải giống struct EventView trong ICommitmentPool.sol.
EVENT_VIEW_COMPONENTS = [
    _p("organizer", "address"),
    _p("registrationDeadline", "uint64"),
    _p("startTime", "uint64"),
    _p("endTime", "uint64"),
    _p("checkInStart", "uint64"),
    _p("checkInEnd", "uint64"),
    _p("qrTtlSeconds", "uint32"),
    _p("capacity", "uint32"),
    _p("depositAmount", "uint256"),
    _p("noShowRule", "uint8", "enum ICommitmentPool.NoShowRule"),
    _p("fundWallet", "address"),
    _p("checkInSigner", "address"),
    _p("status", "uint8", "enum ICommitmentPool.EventStatus"),
    _p("registeredCount", "uint32"),
    _p("checkedInCount", "uint32"),
    _p("claimedCount", "uint32"),
    _p("noShowPool", "uint256"),
    _p("sharePerAttendee", "uint256"),
]

FALLBACK_POOL_ABI: list[dict] = [
    _fn("eventCount", [], [_p("", "uint256")]),
    _fn(
        "getEvent",
        [_p("eventId", "uint256")],
        [_p("", "tuple", "struct ICommitmentPool.EventView", EVENT_VIEW_COMPONENTS)],
    ),
    _fn(
        "ticketOf",
        [_p("eventId", "uint256"), _p("attendee", "address")],
        [_p("status", "uint8", "enum ICommitmentPool.TicketStatus"), _p("claimed", "bool")],
    ),
    _fn("isOrganizer", [_p("account", "address")], [_p("", "bool")]),
    _fn("owner", [], [_p("", "address")]),
    _fn("getAttendees", [_p("eventId", "uint256")], [_p("", "address[]")]),
    _fn(
        "hashCheckIn",
        [_p("eventId", "uint256"), _p("attendee", "address"), _p("nonce", "uint256"), _p("deadline", "uint256")],
        [_p("", "bytes32")],
    ),
]


def load_pool_abi(path: Path) -> tuple[list[dict], str]:
    """Trả về (abi, nguồn). Nhận cả file chỉ chứa mảng ABI lẫn artifact đầy đủ của Foundry."""
    if not path.exists():
        return FALLBACK_POOL_ABI, "fallback"
    data = json.loads(path.read_text(encoding="utf-8"))
    abi = data["abi"] if isinstance(data, dict) else data
    if not isinstance(abi, list):
        raise ValueError(f"{path} không chứa ABI dạng mảng")
    return abi, str(path)
