"""Cấp và tra cứu bằng chứng check-in.

Backend chỉ KÝ giấy xác nhận; attendee tự gửi giao dịch checkIn(...) từ ví của mình.
Contract là bên kiểm tra cuối cùng (chữ ký, hạn, nonce, khung giờ, trạng thái vé).
"""

from __future__ import annotations

import logging
from typing import Annotated

from eth_utils import is_address, to_checksum_address
from fastapi import APIRouter, Query, Request

from app.database import CheckInProof
from app.deps import ChainDep, CurrentAddress, SessionDep, SettingsDep, SignerDep, server_now
from app.errors import ApiError
from app.schemas import CheckInStatusOut, IssueIn, ProofOut
from app.services.qr_signing import compute_deadline, new_nonce
from app.views import latest_proof, proof_out

router = APIRouter(prefix="/checkin", tags=["checkin"])
log = logging.getLogger("commitment_stake.checkin")

MIN_PROOF_LIFETIME_SECONDS = 10


@router.post("/issue", response_model=ProofOut, summary="Cấp bằng chứng check-in (chỉ organizer của sự kiện)")
def issue(
    body: IssueIn,
    caller: CurrentAddress,
    request: Request,
    chain: ChainDep,
    session: SessionDep,
    settings: SettingsDep,
    signer: SignerDep,
) -> ProofOut:
    """Gọi SAU KHI nhân viên đã nhìn tận mắt người tham dự tại cổng."""
    if signer is None:
        raise ApiError(503, "SIGNER_NOT_CONFIGURED", "Backend chưa có QR_SIGNER_PRIVATE_KEY nên chưa cấp được QR.")
    if not request.app.state.issue_limiter.allow(caller):
        raise ApiError(429, "RATE_LIMITED", "Cấp QR quá nhanh. Đợi một phút rồi thử lại.")

    event = chain.get_event(body.eventId)
    if event is None:
        raise ApiError(404, "EVENT_NOT_FOUND", f"Không có sự kiện #{body.eventId} trên contract.")
    if event.organizer != caller:
        raise ApiError(403, "NOT_EVENT_ORGANIZER", "Chỉ organizer của sự kiện này mới được cấp QR check-in.")
    if event.status != "OPEN":
        raise ApiError(409, "EVENT_NOT_OPEN", f"Sự kiện đang ở trạng thái {event.status}, không check-in được nữa.")
    if event.check_in_signer != signer.address:
        raise ApiError(
            409,
            "SIGNER_MISMATCH",
            f"Sự kiện khai báo checkInSigner {event.check_in_signer} nhưng backend ký bằng {signer.address}; "
            "contract sẽ từ chối chữ ký. Sự kiện phải được tạo với địa chỉ lấy từ GET /config.",
        )

    attendee = body.attendee
    ticket = chain.ticket_of(event.event_id, attendee)
    if ticket.status == "CHECKED_IN":
        raise ApiError(409, "ALREADY_CHECKED_IN", "Ví này đã check-in và đã được hoàn cọc.")
    if ticket.status != "REGISTERED":
        raise ApiError(409, "NOT_REGISTERED", "Ví này chưa đăng ký (hoặc đã được hoàn cọc do hủy) sự kiện này.")

    block_time = chain.block_time()
    if block_time < event.check_in_start:
        raise ApiError(409, "CHECKIN_NOT_STARTED", "Chưa đến giờ check-in.")
    if block_time >= event.check_in_end:
        raise ApiError(409, "CHECKIN_CLOSED", "Đã hết giờ check-in.")

    # Ví này vẫn còn bằng chứng đủ lâu thì trả lại bằng chứng cũ, tránh ký tràn lan.
    existing = latest_proof(session, settings, event.event_id, attendee)
    if (
        existing is not None
        and existing.signer == signer.address
        and existing.deadline - block_time >= settings.proof_reuse_min_seconds
    ):
        return proof_out(existing, settings=settings, reused=True)

    deadline = compute_deadline(
        block_time=block_time, qr_ttl_seconds=event.qr_ttl_seconds, check_in_end=event.check_in_end
    )
    if deadline - block_time < MIN_PROOF_LIFETIME_SECONDS:
        raise ApiError(409, "CHECKIN_CLOSING", "Còn quá ít thời gian trước khi hết giờ check-in để cấp QR.")

    nonce = new_nonce()
    signed = signer.sign(
        chain_id=settings.chain_id,
        verifying_contract=settings.verifying_contract,
        event_id=event.event_id,
        attendee=attendee,
        nonce=nonce,
        deadline=deadline,
    )
    record = CheckInProof(
        pool_key=settings.pool_key,
        event_id=event.event_id,
        attendee=signed.attendee,
        nonce=str(nonce),
        deadline=deadline,
        signature=signed.signature,
        signer=signed.signer,
        issued_by=caller,
        issued_at=server_now(),
    )
    session.add(record)
    session.commit()
    session.refresh(record)
    # Nhật ký không ghi chữ ký, càng không ghi khóa.
    log.info("issued check-in proof event=%s attendee=%s by=%s deadline=%s", event.event_id, attendee, caller, deadline)
    return proof_out(record, settings=settings, reused=False)


@router.get("/status", response_model=CheckInStatusOut, summary="Trạng thái vé và bằng chứng còn hạn (nếu có)")
def status(
    eventId: Annotated[int, Query(ge=1)],  # noqa: N803 - giữ đúng tên tham số trong PLAN
    attendee: Annotated[str, Query()],
    chain: ChainDep,
    session: SessionDep,
    settings: SettingsDep,
    signer: SignerDep,
) -> CheckInStatusOut:
    """Nút "Lấy bằng chứng check-in" trong My Ticket gọi endpoint này.

    Bằng chứng gắn với địa chỉ ví attendee nên chỉ chính ví đó dùng được; trả công khai là vô hại.
    """
    if not is_address(attendee):
        raise ApiError(400, "INVALID_ADDRESS", "Địa chỉ attendee không hợp lệ.")
    attendee = to_checksum_address(attendee)
    event = chain.get_event(eventId)
    if event is None:
        raise ApiError(404, "EVENT_NOT_FOUND", f"Không có sự kiện #{eventId} trên contract.")
    ticket = chain.ticket_of(eventId, attendee)

    proof = None
    if ticket.status == "REGISTERED" and event.status == "OPEN" and signer is not None:
        candidate: CheckInProof | None = latest_proof(session, settings, eventId, attendee)
        if candidate is not None and candidate.signer == signer.address and candidate.deadline > chain.block_time():
            proof = proof_out(candidate, settings=settings, reused=True)

    return CheckInStatusOut(
        eventId=eventId, attendee=attendee, ticketStatus=ticket.status, claimed=ticket.claimed, proof=proof
    )
