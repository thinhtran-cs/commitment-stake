"""Dữ liệu GIẢ cho chế độ mock (chưa có contract). Không phải dữ liệu on-chain.

Thời gian tính tương đối với lúc khởi động backend, để luôn có một sự kiện đang mở check-in.
Khởi động lại backend để làm mới thời gian.
"""

from __future__ import annotations

import time

from sqlmodel import Session

from app.config import Settings
from app.database import EventMetadata
from app.services.chain import MockChain

MINUTE = 60
HOUR = 3600
DAY = 86400

# Địa chỉ minh họa (không ai giữ khóa). Viết thường để không phụ thuộc checksum.
DEMO_ADMIN = "0x00000000000000000000000000000000000ad31a"
DEMO_ORGANIZER = "0x0000000000000000000000000000000000000a11"
DEMO_FUND = "0x00000000000000000000000000000000000f00d1"
DEMO_ATTENDEES = [
    "0x7a3f9c2e8b1d4f6a0e5c7b9d2f8a1c3e6b4f0d91",  # DEMO_WALLET trong mockData.js của Trâm Anh
    "0x00000000000000000000000000000000000000b1",
    "0x00000000000000000000000000000000000000b2",
    "0x00000000000000000000000000000000000000b3",
]

MOCK_METADATA = {
    1: ("Workshop: Smart Contract cơ bản", "Viết và deploy một contract đơn giản trên testnet.", "Phòng 204, Nhà E"),
    2: ("Web3 Careers Panel", "Cựu sinh viên chia sẻ hành trình vào ngành blockchain.", "Hội trường A"),
    3: ("Hackathon Kickoff: Build on Avalanche", "Lập đội, chọn đề bài, nhận bộ khởi động.", "Sảnh Nhà Văn hóa"),
}


def build_mock_chain(settings: Settings, signer_address: str, now: int | None = None) -> MockChain:
    t = int(time.time()) if now is None else now
    chain = MockChain(owner=DEMO_ADMIN)
    organizers = list(settings.mock_organizers) or [DEMO_ORGANIZER]
    for org in organizers:
        chain.set_organizer(org)
    organizer = organizers[0]
    common = dict(organizer=organizer, fund_wallet=DEMO_FUND, check_in_signer=signer_address, capacity=40)

    # 1) Đang trong giờ check-in.
    e1 = chain.add_event(
        **common,
        registration_deadline=t - 20 * MINUTE,
        start_time=t - 15 * MINUTE,
        end_time=t + 2 * HOUR,
        check_in_start=t - 15 * MINUTE,
        check_in_end=t + 45 * MINUTE,
        qr_ttl_seconds=10 * MINUTE,
        deposit_amount=3_000_000,
        no_show_rule="ATTENDEE_SPLIT",
    )
    for i, attendee in enumerate(DEMO_ATTENDEES):
        chain.set_ticket(e1, attendee, "CHECKED_IN" if i == 3 else "REGISTERED")

    # 2) Đang mở đăng ký.
    e2 = chain.add_event(
        **{**common, "capacity": 60},
        registration_deadline=t + 2 * DAY,
        start_time=t + 2 * DAY + HOUR,
        end_time=t + 2 * DAY + 3 * HOUR,
        check_in_start=t + 2 * DAY + 30 * MINUTE,
        check_in_end=t + 2 * DAY + 2 * HOUR,
        qr_ttl_seconds=5 * MINUTE,
        deposit_amount=2_000_000,
        no_show_rule="EVENT_FUND",
    )
    chain.set_ticket(e2, DEMO_ATTENDEES[1], "REGISTERED")

    # 3) Đã chốt: 4 người đăng ký, 3 người đến, 1 người vắng (3 mUSDC chia cho 3 người).
    e3 = chain.add_event(
        **common,
        registration_deadline=t - 3 * DAY,
        start_time=t - 2 * DAY,
        end_time=t - 2 * DAY + 3 * HOUR,
        check_in_start=t - 2 * DAY,
        check_in_end=t - 2 * DAY + HOUR,
        qr_ttl_seconds=10 * MINUTE,
        deposit_amount=3_000_000,
        no_show_rule="ATTENDEE_SPLIT",
    )
    for i, attendee in enumerate(DEMO_ATTENDEES):
        chain.set_ticket(e3, attendee, "REGISTERED" if i == 0 else "CHECKED_IN", claimed=i == 1)
    chain.update_event(e3, status="FINALIZED", no_show_pool=3_000_000, share_per_attendee=1_000_000)
    return chain


def seed_mock_metadata(session: Session, settings: Settings) -> None:
    for event_id, (title, description, location) in MOCK_METADATA.items():
        if session.get(EventMetadata, (settings.pool_key, event_id)) is None:
            session.add(
                EventMetadata(
                    pool_key=settings.pool_key,
                    event_id=event_id,
                    title=title,
                    description=description,
                    location=location,
                    updated_by=DEMO_ORGANIZER,
                    updated_at=int(time.time()),
                )
            )
    session.commit()
