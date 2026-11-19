"""Đăng nhập bằng ví: backend đưa một chuỗi ngẫu nhiên (challenge), ví ký, backend kiểm tra chữ ký.

Ký tin nhắn kiểu này (EIP-191, personal_sign) không tốn phí và không gửi giao dịch.
Frontend dùng: signMessage({ message }) của wagmi/viem với đúng chuỗi `message` backend trả về.
"""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timezone

from eth_account import Account
from eth_account.messages import encode_defunct
from eth_utils import to_checksum_address
from hexbytes import HexBytes
from sqlmodel import Session, select

from app.database import AuthChallenge, AuthSession
from app.errors import ApiError


def build_login_message(*, address: str, chain_id: int, nonce: str, expires_at: int) -> str:
    # Chỉ dùng ký tự ASCII để chuỗi giống hệt nhau giữa Python và JavaScript.
    expires = datetime.fromtimestamp(expires_at, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return (
        "Commitment Stake - sign in\n"
        "\n"
        f"Address: {address}\n"
        f"Chain ID: {chain_id}\n"
        f"Nonce: {nonce}\n"
        f"Expires: {expires}\n"
        "\n"
        "Signing this message is free and does not send a transaction."
    )


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_challenge(session: Session, *, address: str, chain_id: int, ttl: int, now: int) -> AuthChallenge:
    address = to_checksum_address(address)
    nonce = secrets.token_hex(16)
    expires_at = now + ttl
    challenge = AuthChallenge(
        nonce=nonce,
        address=address,
        message=build_login_message(address=address, chain_id=chain_id, nonce=nonce, expires_at=expires_at),
        expires_at=expires_at,
    )
    session.add(challenge)
    session.commit()
    session.refresh(challenge)
    return challenge


@dataclass(frozen=True)
class IssuedToken:
    token: str
    address: str
    expires_at: int


def verify_challenge(
    session: Session, *, address: str, nonce: str, signature: str, token_ttl: int, now: int
) -> IssuedToken:
    address = to_checksum_address(address)
    challenge = session.get(AuthChallenge, nonce)
    if challenge is None or challenge.address != address:
        raise ApiError(401, "CHALLENGE_NOT_FOUND", "Không tìm thấy challenge cho ví này. Hãy xin challenge mới.")
    if challenge.used:
        raise ApiError(401, "CHALLENGE_USED", "Challenge này đã được dùng. Hãy xin challenge mới.")
    if challenge.expires_at < now:
        raise ApiError(401, "CHALLENGE_EXPIRED", "Challenge đã hết hạn. Hãy xin challenge mới.")
    # Đánh dấu đã dùng trước khi kiểm tra chữ ký: chữ ký sai cũng làm hỏng challenge này.
    challenge.used = True
    session.add(challenge)
    session.commit()

    try:
        recovered = Account.recover_message(encode_defunct(text=challenge.message), signature=HexBytes(signature))
    except Exception as exc:  # noqa: BLE001 - chữ ký sai định dạng
        raise ApiError(401, "BAD_SIGNATURE", "Chữ ký không hợp lệ.") from exc
    if recovered != address:
        raise ApiError(401, "BAD_SIGNATURE", "Chữ ký không phải của ví này.")

    token = secrets.token_urlsafe(32)
    expires_at = now + token_ttl
    session.add(AuthSession(token_hash=hash_token(token), address=address, expires_at=expires_at))
    session.commit()
    return IssuedToken(token=token, address=address, expires_at=expires_at)


def resolve_token(session: Session, token: str, *, now: int) -> str:
    record = session.get(AuthSession, hash_token(token))
    if record is None or record.expires_at < now:
        raise ApiError(401, "NOT_AUTHENTICATED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.")
    return record.address


def revoke_token(session: Session, token: str) -> None:
    record = session.get(AuthSession, hash_token(token))
    if record is not None:
        session.delete(record)
        session.commit()


def purge_expired(session: Session, *, now: int) -> None:
    for model in (AuthChallenge, AuthSession):
        for row in session.exec(select(model).where(model.expires_at < now)).all():
            session.delete(row)
    session.commit()
