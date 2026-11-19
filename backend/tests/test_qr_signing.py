"""Kiểm tra chữ ký EIP-712 khớp đúng chuẩn mà OpenZeppelin EIP712 (Solidity) dùng.

Không có Solidity ở đây, nên test tự tính lại digest theo đặc tả EIP-712 bằng keccak + abi.encode,
độc lập với thư viện eth-account, rồi so với kết quả của dịch vụ ký.
"""

from __future__ import annotations

import json

import pytest
from eth_abi import encode
from eth_account import Account
from eth_utils import keccak

from app.config import REPO_DIR
from app.services import qr_signing as q

POOL = "0x1111111111111111111111111111111111111111"
ATTENDEE = "0x2222222222222222222222222222222222222222"


def manual_digest(chain_id: int, verifying: str, event_id: int, attendee: str, nonce: int, deadline: int) -> bytes:
    domain_typehash = keccak(text="EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)")
    domain_separator = keccak(
        encode(
            ["bytes32", "bytes32", "bytes32", "uint256", "address"],
            [domain_typehash, keccak(text="CommitmentStake"), keccak(text="1"), chain_id, verifying],
        )
    )
    checkin_typehash = keccak(text="CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)")
    struct_hash = keccak(
        encode(["bytes32", "uint256", "address", "uint256", "uint256"], [checkin_typehash, event_id, attendee, nonce, deadline])
    )
    return keccak(b"\x19\x01" + domain_separator + struct_hash)


def test_typehash_is_the_agreed_string():
    assert q.CHECKIN_TYPE_STRING == "CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)"
    assert q.CHECKIN_TYPEHASH == keccak(text=q.CHECKIN_TYPE_STRING)


@pytest.mark.parametrize("nonce", [1, 8172635, 2**128 - 1, 2**256 - 1])
def test_digest_matches_independent_eip712_computation(nonce):
    typed = q.build_typed_data(
        chain_id=43113, verifying_contract=POOL, event_id=7, attendee=ATTENDEE, nonce=nonce, deadline=1_795_000_600
    )
    ours = q.digest_of(q.signable(typed))
    assert ours == manual_digest(43113, POOL, 7, ATTENDEE, nonce, 1_795_000_600)


def test_signature_format_is_what_openzeppelin_ecdsa_expects():
    signer = q.CheckInSigner(Account.create().key.to_0x_hex())
    signed = signer.sign(
        chain_id=43113, verifying_contract=POOL, event_id=1, attendee=ATTENDEE, nonce=42, deadline=1_795_000_600
    )
    raw = bytes.fromhex(signed.signature[2:])
    assert signed.signature.startswith("0x") and len(raw) == 65
    assert raw[64] in (27, 28)  # ECDSA.recover của OpenZeppelin cần v = 27/28
    assert int.from_bytes(raw[32:64], "big") <= 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0  # s thấp
    assert signed.digest == "0x" + manual_digest(43113, POOL, 1, ATTENDEE, 42, 1_795_000_600).hex()
    typed = q.build_typed_data(
        chain_id=43113, verifying_contract=POOL, event_id=1, attendee=ATTENDEE, nonce=42, deadline=1_795_000_600
    )
    assert q.recover_signer(typed, signed.signature) == signer.address


@pytest.mark.parametrize(
    "field,value",
    [("event_id", 2), ("attendee", "0x3333333333333333333333333333333333333333"), ("nonce", 43), ("deadline", 1),
     ("chain_id", 43114), ("verifying_contract", "0x4444444444444444444444444444444444444444")],
)
def test_changing_any_field_breaks_the_signature(field, value):
    signer = q.CheckInSigner(Account.create().key.to_0x_hex())
    base = dict(chain_id=43113, verifying_contract=POOL, event_id=1, attendee=ATTENDEE, nonce=42, deadline=1_795_000_600)
    signed = signer.sign(**base)
    tampered = q.build_typed_data(**{**base, field: value})
    assert q.recover_signer(tampered, signed.signature) != signer.address


def test_values_outside_uint256_are_rejected():
    with pytest.raises(ValueError):
        q.build_typed_data(chain_id=1, verifying_contract=POOL, event_id=1, attendee=ATTENDEE, nonce=2**256, deadline=1)
    with pytest.raises(ValueError):
        q.build_typed_data(chain_id=1, verifying_contract=POOL, event_id=-1, attendee=ATTENDEE, nonce=1, deadline=1)


def test_deadline_never_exceeds_check_in_end():
    assert q.compute_deadline(block_time=1000, qr_ttl_seconds=600, check_in_end=5000) == 1600
    assert q.compute_deadline(block_time=1000, qr_ttl_seconds=600, check_in_end=1300) == 1300


def test_nonce_is_random_and_positive():
    nonces = {q.new_nonce() for _ in range(200)}
    assert len(nonces) == 200 and all(0 < n < 2**128 for n in nonces)


def test_signer_repr_does_not_leak_key():
    key = Account.create().key.to_0x_hex()
    assert key[2:] not in repr(q.CheckInSigner(key))


def test_shared_test_vector_is_valid():
    """shared/eip712/checkin-test-vector.json là bộ dữ liệu Như dùng để test chéo bên Solidity."""
    path = REPO_DIR / "shared" / "eip712" / "checkin-test-vector.json"
    vector = json.loads(path.read_text(encoding="utf-8"))
    d, m = vector["domain"], vector["message"]
    typed = q.build_typed_data(
        chain_id=d["chainId"], verifying_contract=d["verifyingContract"], event_id=int(m["eventId"]),
        attendee=m["attendee"], nonce=int(m["nonce"]), deadline=int(m["deadline"]),
    )
    digest = q.digest_of(q.signable(typed))
    assert "0x" + digest.hex() == vector["digest"]
    assert digest == manual_digest(d["chainId"], d["verifyingContract"], int(m["eventId"]), m["attendee"],
                                   int(m["nonce"]), int(m["deadline"]))
    assert "0x" + q.CHECKIN_TYPEHASH.hex() == vector["checkInTypehash"]
    assert q.recover_signer(typed, vector["signature"]) == vector["signer"]
