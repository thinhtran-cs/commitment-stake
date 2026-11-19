"""Ký "giấy xác nhận có mặt" theo chuẩn EIP-712.

Phải khớp từng byte với CommitmentPool (Solidity, OpenZeppelin EIP712):
    Domain : EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)
             name = "CommitmentStake", version = "1"
    Kiểu   : CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)
Chữ ký trả về dạng 0x + 65 byte (r, s, v) với v = 27 hoặc 28, đúng định dạng ECDSA.recover
của OpenZeppelin chấp nhận.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass

from eth_account import Account
from eth_account.messages import SignableMessage, encode_typed_data
from eth_utils import keccak, to_checksum_address

DOMAIN_NAME = "CommitmentStake"
DOMAIN_VERSION = "1"
CHECKIN_TYPE_STRING = "CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)"
CHECKIN_TYPEHASH = keccak(text=CHECKIN_TYPE_STRING)

EIP712_DOMAIN_FIELDS = [
    {"name": "name", "type": "string"},
    {"name": "version", "type": "string"},
    {"name": "chainId", "type": "uint256"},
    {"name": "verifyingContract", "type": "address"},
]
CHECKIN_FIELDS = [
    {"name": "eventId", "type": "uint256"},
    {"name": "attendee", "type": "address"},
    {"name": "nonce", "type": "uint256"},
    {"name": "deadline", "type": "uint256"},
]

UINT256_MAX = 2**256 - 1


def build_typed_data(
    *, chain_id: int, verifying_contract: str, event_id: int, attendee: str, nonce: int, deadline: int
) -> dict:
    for name, value in (("eventId", event_id), ("nonce", nonce), ("deadline", deadline)):
        if not 0 <= value <= UINT256_MAX:
            raise ValueError(f"{name} nằm ngoài khoảng uint256")
    return {
        "types": {"EIP712Domain": EIP712_DOMAIN_FIELDS, "CheckIn": CHECKIN_FIELDS},
        "primaryType": "CheckIn",
        "domain": {
            "name": DOMAIN_NAME,
            "version": DOMAIN_VERSION,
            "chainId": chain_id,
            "verifyingContract": to_checksum_address(verifying_contract),
        },
        "message": {
            "eventId": event_id,
            "attendee": to_checksum_address(attendee),
            "nonce": nonce,
            "deadline": deadline,
        },
    }


def signable(typed: dict) -> SignableMessage:
    return encode_typed_data(full_message=typed)


def digest_of(message: SignableMessage) -> bytes:
    """Giá trị 32 byte mà ví ký, bằng _hashTypedDataV4(...) trong Solidity."""
    return keccak(b"\x19" + bytes(message.version) + message.header + message.body)


def recover_signer(typed: dict, signature: str | bytes) -> str:
    return Account.recover_message(signable(typed), signature=signature)


def new_nonce() -> int:
    """Nonce ngẫu nhiên 128 bit: đủ để không trùng, vẫn nằm gọn trong uint256."""
    return secrets.randbits(128) or 1


def compute_deadline(*, block_time: int, qr_ttl_seconds: int, check_in_end: int) -> int:
    """deadline = min(thời gian block mới nhất + TTL, checkInEnd) — xem PLAN mục 4.3."""
    return min(block_time + qr_ttl_seconds, check_in_end)


@dataclass(frozen=True)
class SignedCheckIn:
    event_id: int
    attendee: str
    nonce: int
    deadline: int
    signature: str  # 0x + 130 ký tự hex
    signer: str
    digest: str  # 0x + 64 ký tự hex


class CheckInSigner:
    """Giữ khóa ký check-in. Không bao giờ in khóa ra ngoài."""

    def __init__(self, private_key: str) -> None:
        self._account = Account.from_key(private_key)

    def __repr__(self) -> str:
        return f"CheckInSigner(address={self.address})"

    @property
    def address(self) -> str:
        return self._account.address

    def sign(
        self, *, chain_id: int, verifying_contract: str, event_id: int, attendee: str, nonce: int, deadline: int
    ) -> SignedCheckIn:
        typed = build_typed_data(
            chain_id=chain_id,
            verifying_contract=verifying_contract,
            event_id=event_id,
            attendee=attendee,
            nonce=nonce,
            deadline=deadline,
        )
        message = signable(typed)
        signed = self._account.sign_message(message)
        signature = signed.signature.to_0x_hex()
        if len(signed.signature) != 65 or signed.signature[64] not in (27, 28):
            raise RuntimeError("Chữ ký không đúng định dạng 65 byte với v = 27/28")
        return SignedCheckIn(
            event_id=event_id,
            attendee=typed["message"]["attendee"],
            nonce=nonce,
            deadline=deadline,
            signature=signature,
            signer=self.address,
            digest="0x" + digest_of(message).hex(),
        )
