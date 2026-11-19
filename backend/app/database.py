"""Database SQLite (qua SQLModel): chỉ lưu dữ liệu off-chain.

Thời gian lưu bằng số nguyên Unix giây để tránh lỗi so sánh datetime có/không múi giờ
(SQLite không giữ múi giờ). Số lớn kiểu uint256 (nonce) lưu dạng chuỗi.
"""

from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy.engine import Engine
from sqlmodel import Field, Session, SQLModel, create_engine


class EventMetadata(SQLModel, table=True):
    """Mô tả sự kiện. Khóa = (địa chỉ pool, eventId) vì mỗi lần deploy lại eventId đếm lại từ 1."""

    __tablename__ = "event_metadata"

    pool_key: str = Field(primary_key=True)
    event_id: int = Field(primary_key=True)
    title: str
    description: str = ""
    location: str = ""
    banner_url: str | None = None
    updated_by: str
    updated_at: int


class AuthChallenge(SQLModel, table=True):
    """Chuỗi ngẫu nhiên cho ví ký khi đăng nhập. Dùng một lần, có hạn."""

    __tablename__ = "auth_challenge"

    nonce: str = Field(primary_key=True)
    address: str = Field(index=True)
    message: str
    expires_at: int
    used: bool = False


class AuthSession(SQLModel, table=True):
    """Phiên đăng nhập. Chỉ lưu SHA-256 của token, không lưu token gốc."""

    __tablename__ = "auth_session"

    token_hash: str = Field(primary_key=True)
    address: str = Field(index=True)
    expires_at: int


class CheckInProof(SQLModel, table=True):
    """Nhật ký mỗi lần cấp bằng chứng check-in (audit log)."""

    __tablename__ = "checkin_proof"

    id: int | None = Field(default=None, primary_key=True)
    pool_key: str = Field(index=True)
    event_id: int = Field(index=True)
    attendee: str = Field(index=True)
    nonce: str
    deadline: int
    signature: str
    signer: str
    issued_by: str
    issued_at: int


def make_engine(database_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args)


def init_db(engine: Engine) -> None:
    SQLModel.metadata.create_all(engine)


def session_scope(engine: Engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
