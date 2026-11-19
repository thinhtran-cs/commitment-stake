from __future__ import annotations

from typing import Annotated

from eth_utils import is_address, to_checksum_address
from fastapi import APIRouter, Depends, Query

from app.deps import ChainDep, CurrentAddress, SessionDep, SettingsDep, bearer_token, server_now
from app.errors import ApiError
from app.formatting import iso_time
from app.schemas import ChallengeOut, MeOut, TokenOut, VerifyIn
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/challenge", response_model=ChallengeOut, summary="Bước 1 đăng nhập: lấy chuỗi để ví ký")
def challenge(
    address: Annotated[str, Query(description="Địa chỉ ví muốn đăng nhập")],
    session: SessionDep,
    settings: SettingsDep,
) -> ChallengeOut:
    if not is_address(address):
        raise ApiError(400, "INVALID_ADDRESS", "Địa chỉ ví không hợp lệ.")
    now = server_now()
    auth_service.purge_expired(session, now=now)
    item = auth_service.create_challenge(
        session,
        address=to_checksum_address(address),
        chain_id=settings.chain_id,
        ttl=settings.auth_challenge_ttl_seconds,
        now=now,
    )
    return ChallengeOut(
        address=item.address,
        nonce=item.nonce,
        message=item.message,
        expiresAt=iso_time(item.expires_at, settings.utc_offset_hours),
    )


@router.post("/verify", response_model=TokenOut, summary="Bước 2 đăng nhập: gửi chữ ký, nhận token")
def verify(body: VerifyIn, session: SessionDep, settings: SettingsDep) -> TokenOut:
    issued = auth_service.verify_challenge(
        session,
        address=body.address,
        nonce=body.nonce,
        signature=body.signature,
        token_ttl=settings.auth_token_ttl_seconds,
        now=server_now(),
    )
    return TokenOut(
        token=issued.token,
        address=issued.address,
        expiresAt=iso_time(issued.expires_at, settings.utc_offset_hours),
    )


@router.get("/me", response_model=MeOut, summary="Ví đang đăng nhập và vai trò (đọc từ contract)")
def me(address: CurrentAddress, chain: ChainDep) -> MeOut:
    return MeOut(address=address, isOrganizer=chain.is_organizer(address), isAdmin=chain.owner() == address)


@router.post("/logout", status_code=204, summary="Hủy token hiện tại")
def logout(token: Annotated[str, Depends(bearer_token)], session: SessionDep) -> None:
    auth_service.revoke_token(session, token)
