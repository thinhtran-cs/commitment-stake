"""Các dependency dùng chung cho route: cấu hình, lớp đọc chain, phiên DB, người đang đăng nhập."""

from __future__ import annotations

import time
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Header, Request
from sqlmodel import Session

from app.config import Settings
from app.errors import ApiError
from app.services.auth import resolve_token
from app.services.chain import ChainReader
from app.services.qr_signing import CheckInSigner


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_chain(request: Request) -> ChainReader:
    return request.app.state.chain


def get_signer(request: Request) -> CheckInSigner | None:
    return request.app.state.signer


def get_session(request: Request) -> Iterator[Session]:
    with Session(request.app.state.engine) as session:
        yield session


def server_now() -> int:
    return int(time.time())


def bearer_token(authorization: Annotated[str | None, Header()] = None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ApiError(401, "NOT_AUTHENTICATED", "Cần đăng nhập bằng ví (thiếu header Authorization: Bearer <token>).")
    token = authorization[7:].strip()
    if not token:
        raise ApiError(401, "NOT_AUTHENTICATED", "Token rỗng.")
    return token


def current_address(
    token: Annotated[str, Depends(bearer_token)],
    session: Annotated[Session, Depends(get_session)],
) -> str:
    return resolve_token(session, token, now=server_now())


SettingsDep = Annotated[Settings, Depends(get_settings)]
ChainDep = Annotated[ChainReader, Depends(get_chain)]
SessionDep = Annotated[Session, Depends(get_session)]
SignerDep = Annotated[CheckInSigner | None, Depends(get_signer)]
CurrentAddress = Annotated[str, Depends(current_address)]
