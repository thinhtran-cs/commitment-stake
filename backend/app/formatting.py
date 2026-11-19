"""Đổi dữ liệu on-chain sang dạng hiển thị: số tiền, thời gian, nhãn trạng thái."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

USDC_DECIMALS = 6


def format_units(raw: int, decimals: int = USDC_DECIMALS) -> str:
    """3000000 -> "3.00"; 2500001 -> "2.500001". Tính bằng số nguyên/Decimal, không dùng float."""
    value = Decimal(raw) / (Decimal(10) ** decimals)
    text = format(value, "f")
    if "." not in text:
        text += "."
    whole, frac = text.split(".")
    frac = frac.rstrip("0").ljust(2, "0")
    return f"{whole}.{frac}"


def iso_time(unix_seconds: int, utc_offset_hours: int) -> str:
    """Unix giây -> ISO 8601 có múi giờ, ví dụ 2026-11-20T08:00:00+07:00."""
    tz = timezone(timedelta(hours=utc_offset_hours))
    return datetime.fromtimestamp(unix_seconds, tz=tz).isoformat()


def display_status(*, status: str, now: int, registration_deadline: int, check_in_end: int, end_time: int,
                   registered: int, capacity: int) -> str:
    """Nhãn hiển thị cho giao diện (khớp bộ lọc Open / Closed / Ended của Trâm Anh, thêm Cancelled).

    Trạng thái thật trên contract vẫn là `status` (OPEN / FINALIZED / CANCELLED).
    """
    if status == "CANCELLED":
        return "cancelled"
    if status == "FINALIZED" or now >= max(check_in_end, end_time):
        return "ended"
    if now >= registration_deadline or registered >= capacity:
        return "closed"
    return "open"
