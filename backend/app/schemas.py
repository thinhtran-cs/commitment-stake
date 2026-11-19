"""Hình dạng dữ liệu vào/ra của API. Tên trường dùng camelCase, khớp PLAN mục 4.1.

Quy ước số:
- Số tiền: chuỗi "3.00" để hiển thị + chuỗi số nguyên "...Raw" (đơn vị nhỏ nhất) để gửi lên contract.
- nonce là uint256 nên luôn là CHUỖI: JavaScript mất chính xác với số nguyên lớn hơn 2^53.
- Thời gian: chuỗi ISO 8601 có múi giờ, kèm số Unix giây (...Unix) cho chỗ cần tính toán.
"""

from __future__ import annotations

from typing import Literal

from eth_utils import is_address, to_checksum_address
from pydantic import BaseModel, Field, field_validator


def _address(value: str) -> str:
    if not isinstance(value, str) or not is_address(value):
        raise ValueError("không phải địa chỉ ví hợp lệ")
    return to_checksum_address(value)


class HealthOut(BaseModel):
    status: Literal["ok"]
    mode: Literal["rpc", "mock"]


class Eip712DomainOut(BaseModel):
    name: str
    version: str
    chainId: int
    verifyingContract: str


class ConfigOut(BaseModel):
    mode: Literal["rpc", "mock"]
    chainId: int
    explorerUrl: str
    commitmentPoolAddress: str | None
    mockUsdcAddress: str | None
    checkInSignerAddress: str | None
    usdcDecimals: int
    eip712Domain: Eip712DomainOut
    checkInTypeString: str
    abiSource: str | None


class EventOut(BaseModel):
    eventId: int
    title: str
    description: str
    location: str
    bannerUrl: str | None
    hasMetadata: bool
    organizer: str
    fundWallet: str
    checkInSigner: str
    depositAmount: str
    depositAmountRaw: str
    capacity: int
    registrationDeadline: str
    startTime: str
    endTime: str
    checkInStart: str
    checkInEnd: str
    registrationDeadlineUnix: int
    startTimeUnix: int
    endTimeUnix: int
    checkInStartUnix: int
    checkInEndUnix: int
    qrTtlSeconds: int
    noShowRule: Literal["EVENT_FUND", "ATTENDEE_SPLIT"]
    status: Literal["OPEN", "FINALIZED", "CANCELLED"]
    displayStatus: Literal["open", "closed", "ended", "cancelled"]
    registeredCount: int
    checkedInCount: int
    seatsLeft: int


class StatsOut(BaseModel):
    eventId: int
    status: Literal["OPEN", "FINALIZED", "CANCELLED"]
    capacity: int
    registeredCount: int
    checkedInCount: int
    notCheckedInCount: int
    noShowCount: int | None = Field(description="Chỉ có sau khi hết giờ check-in; trước đó là null.")
    claimedCount: int
    checkInRatePercent: int
    totalDeposited: str
    totalDepositedRaw: str
    totalRefunded: str
    totalRefundedRaw: str
    noShowPool: str
    noShowPoolRaw: str
    sharePerAttendee: str
    sharePerAttendeeRaw: str


class AttendeeOut(BaseModel):
    address: str
    status: Literal["NONE", "REGISTERED", "CHECKED_IN", "CANCEL_REFUNDED"]
    claimed: bool


class MetadataIn(BaseModel):
    eventId: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    location: str = Field(default="", max_length=200)
    bannerUrl: str | None = Field(default=None, max_length=500)

    @field_validator("title", "description", "location")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()

    @field_validator("title")
    @classmethod
    def _title_not_blank(cls, value: str) -> str:
        if not value:
            raise ValueError("tiêu đề không được để trống")
        return value

    @field_validator("bannerUrl")
    @classmethod
    def _banner(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        value = value.strip()
        if not value.startswith("https://"):
            raise ValueError("bannerUrl phải là đường dẫn https://")
        return value


class ChallengeOut(BaseModel):
    address: str
    nonce: str
    message: str
    expiresAt: str


class VerifyIn(BaseModel):
    address: str
    nonce: str = Field(min_length=8, max_length=64)
    signature: str = Field(pattern=r"^0x[0-9a-fA-F]{130}$")

    @field_validator("address")
    @classmethod
    def _check_address(cls, value: str) -> str:
        return _address(value)


class TokenOut(BaseModel):
    token: str
    address: str
    expiresAt: str


class MeOut(BaseModel):
    address: str
    isOrganizer: bool
    isAdmin: bool


class IssueIn(BaseModel):
    eventId: int = Field(ge=1)
    attendee: str

    @field_validator("attendee")
    @classmethod
    def _check_attendee(cls, value: str) -> str:
        return _address(value)


class ProofOut(BaseModel):
    eventId: int
    attendee: str
    nonce: str
    deadline: int
    deadlineIso: str
    signature: str
    signer: str
    chainId: int
    verifyingContract: str
    checkInUrl: str
    reused: bool


class CheckInStatusOut(BaseModel):
    eventId: int
    attendee: str
    ticketStatus: Literal["NONE", "REGISTERED", "CHECKED_IN", "CANCEL_REFUNDED"]
    claimed: bool
    proof: ProofOut | None
