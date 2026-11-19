"""Kiểm tra RpcChain giải mã đúng dữ liệu ABI, dùng một "nút RPC giả" thay cho Fuji.

Nút giả trả về dữ liệu mã hóa ABI y như contract thật, nên test đi qua đúng đường giải mã của web3.py
(kể cả struct EventView và block có extraData dài như Avalanche C-Chain).
"""

from __future__ import annotations

import json
from dataclasses import replace

import pytest
from eth_abi import decode, encode
from eth_account import Account
from eth_utils import function_signature_to_4byte_selector, to_checksum_address
from fastapi.testclient import TestClient
from web3.providers.base import BaseProvider

from app.factory import create_app
from app.services.chain import ChainError, RpcChain
from app.services.pool_abi import FALLBACK_POOL_ABI
from tests.conftest import T0, make_settings

POOL = "0x1111111111111111111111111111111111111111"
ORGANIZER = to_checksum_address("0x00000000000000000000000000000000000000aa")
FUND = to_checksum_address("0x00000000000000000000000000000000000000bb")
OWNER = to_checksum_address("0x00000000000000000000000000000000000000cc")
ATTENDEE = to_checksum_address("0x00000000000000000000000000000000000000dd")
EVENT_TUPLE = "(address,uint64,uint64,uint64,uint64,uint64,uint32,uint32,uint256,uint8,address,address,uint8,uint32,uint32,uint32,uint256,uint256)"


def sel(signature: str) -> str:
    return "0x" + function_signature_to_4byte_selector(signature).hex()


class FakeFuji(BaseProvider):
    def __init__(self, signer: str, fail: bool = False) -> None:
        super().__init__()
        self.signer = signer
        self.fail = fail
        self.count = 1
        self.calls: list[str] = []

    def make_request(self, method, params):
        if self.fail:
            raise ConnectionError("RPC không phản hồi")
        if method == "eth_chainId":
            return {"jsonrpc": "2.0", "id": 1, "result": hex(43113)}
        if method == "eth_getBlockByNumber":
            block = {
                "number": "0x10", "hash": "0x" + "ab" * 32, "parentHash": "0x" + "cd" * 32,
                "timestamp": hex(T0), "extraData": "0x" + "00" * 80,  # Avalanche: dài hơn 32 byte
                "transactions": [], "gasLimit": "0x1", "gasUsed": "0x0", "miner": "0x" + "00" * 20,
            }
            return {"jsonrpc": "2.0", "id": 1, "result": block}
        if method == "eth_getCode":
            return {"jsonrpc": "2.0", "id": 1, "result": "0x6001"}
        if method == "eth_call":
            data = params[0]["data"]
            selector, args = data[:10], bytes.fromhex(data[10:])
            self.calls.append(selector)
            return {"jsonrpc": "2.0", "id": 1, "result": "0x" + self.answer(selector, args).hex()}
        raise NotImplementedError(method)

    def answer(self, selector: str, args: bytes) -> bytes:
        if selector == sel("eventCount()"):
            return encode(["uint256"], [self.count])
        if selector == sel("getEvent(uint256)"):
            (event_id,) = decode(["uint256"], args)
            assert 1 <= event_id <= self.count
            view = (ORGANIZER, T0 - 3600, T0 - 600, T0 + 3 * 3600, T0 - 600, T0 + 3600, 600, 50, 3_000_000, 1, FUND,
                    self.signer, 0, 2, 1, 0, 0, 0)
            return encode([EVENT_TUPLE], [view])
        if selector == sel("ticketOf(uint256,address)"):
            _, who = decode(["uint256", "address"], args)
            return encode(["uint8", "bool"], [1 if to_checksum_address(who) == ATTENDEE else 0, False])
        if selector == sel("isOrganizer(address)"):
            (who,) = decode(["address"], args)
            return encode(["bool"], [to_checksum_address(who) == ORGANIZER])
        if selector == sel("owner()"):
            return encode(["address"], [OWNER])
        if selector == sel("getAttendees(uint256)"):
            return encode(["address[]"], [[ATTENDEE]])
        raise NotImplementedError(selector)


@pytest.fixture
def signer():
    return Account.create()


def _rpc_settings(tmp_path, signer, **extra):
    return make_settings(tmp_path, signer, chain_mode="rpc", pool_address=POOL,
                         pool_abi_file=tmp_path / "missing.json", **extra)


def test_reads_and_decodes_struct(tmp_path, signer):
    chain = RpcChain(_rpc_settings(tmp_path, signer), provider=FakeFuji(signer.address))
    assert chain.abi_source == "fallback"
    assert chain.event_count() == 1
    event = chain.get_event(1)
    assert event.organizer == ORGANIZER and event.capacity == 50 and event.deposit_amount == 3_000_000
    assert event.no_show_rule == "ATTENDEE_SPLIT" and event.status == "OPEN"
    assert event.registered_count == 2 and event.checked_in_count == 1 and event.check_in_signer == signer.address
    assert chain.get_event(2) is None and chain.get_event(0) is None
    assert chain.ticket_of(1, ATTENDEE).status == "REGISTERED"
    assert chain.ticket_of(1, OWNER).status == "NONE"
    assert chain.is_organizer(ORGANIZER) and not chain.is_organizer(OWNER)
    assert chain.owner() == OWNER
    assert chain.attendees(1) == [ATTENDEE]
    assert chain.block_time() == T0  # block có extraData 80 byte vẫn đọc được


def test_reads_are_cached_briefly(tmp_path, signer):
    provider = FakeFuji(signer.address)
    chain = RpcChain(_rpc_settings(tmp_path, signer), provider=provider)
    chain.get_event(1)
    chain.get_event(1)
    assert provider.calls.count(sel("getEvent(uint256)")) == 1


def test_foundry_artifact_abi_is_accepted(tmp_path, signer):
    artifact = tmp_path / "CommitmentPool.json"
    artifact.write_text(json.dumps({"abi": FALLBACK_POOL_ABI, "bytecode": {"object": "0x"}}))
    settings = replace(_rpc_settings(tmp_path, signer), pool_abi_file=artifact)
    chain = RpcChain(settings, provider=FakeFuji(signer.address))
    assert chain.abi_source == str(artifact) and chain.get_event(1).capacity == 50


def test_abi_with_renamed_field_is_reported(tmp_path, signer):
    abi = json.loads(json.dumps(FALLBACK_POOL_ABI))
    for fn in abi:
        if fn["name"] == "getEvent":
            fn["outputs"][0]["components"][7]["name"] = "maxSeats"  # Như đặt tên khác 'capacity'
    path = tmp_path / "renamed.json"
    path.write_text(json.dumps(abi))
    chain = RpcChain(replace(_rpc_settings(tmp_path, signer), pool_abi_file=path), provider=FakeFuji(signer.address))
    with pytest.raises(ChainError, match="capacity"):
        chain.get_event(1)


def test_abi_missing_function_is_reported(tmp_path, signer):
    abi = [fn for fn in FALLBACK_POOL_ABI if fn["name"] != "owner"]
    path = tmp_path / "noowner.json"
    path.write_text(json.dumps(abi))
    chain = RpcChain(replace(_rpc_settings(tmp_path, signer), pool_abi_file=path), provider=FakeFuji(signer.address))
    with pytest.raises(ChainError, match="owner"):
        chain.owner()


def test_api_end_to_end_in_rpc_mode(tmp_path, signer):
    settings = _rpc_settings(tmp_path, signer)
    client = TestClient(create_app(settings, RpcChain(settings, provider=FakeFuji(signer.address))))
    events = client.get("/events").json()
    assert [e["eventId"] for e in events] == [1] and events[0]["seatsLeft"] == 48
    cfg = client.get("/config").json()
    assert cfg["mode"] == "rpc" and cfg["eip712Domain"]["verifyingContract"] == POOL
    assert cfg["commitmentPoolAddress"] == POOL and cfg["abiSource"] == "fallback"


def test_rpc_failure_becomes_503(tmp_path, signer):
    settings = _rpc_settings(tmp_path, signer)
    client = TestClient(create_app(settings, RpcChain(settings, provider=FakeFuji(signer.address, fail=True))))
    r = client.get("/events")
    assert r.status_code == 503 and r.json()["error"]["code"] == "CHAIN_UNAVAILABLE"


def test_event_created_moments_ago_is_found_despite_cache(tmp_path, signer):
    """Frontend gửi metadata ngay sau createEvent: backend không được trả 404 vì eventCount còn lưu tạm."""
    provider = FakeFuji(signer.address)
    chain = RpcChain(_rpc_settings(tmp_path, signer), provider=provider)
    assert chain.event_count() == 1
    provider.count = 2  # vừa có giao dịch createEvent mới
    assert chain.get_event(2) is not None
    assert chain.get_event(3) is None
