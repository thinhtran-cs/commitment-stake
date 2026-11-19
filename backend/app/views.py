"""Ghép dữ liệu on-chain (contract) với metadata off-chain (SQLite) thành dữ liệu trả cho frontend."""

from __future__ import annotations

from collections.abc import Iterable
from urllib.parse import urlencode

from sqlmodel import Session, select

from app.config import Settings
from app.database import CheckInProof, EventMetadata
from app.formatting import display_status, format_units, iso_time
from app.schemas import EventOut, ProofOut, StatsOut
from app.services.chain import OnchainEvent


def load_metadata(session: Session, settings: Settings, event_ids: Iterable[int]) -> dict[int, EventMetadata]:
    ids = list(event_ids)
    if not ids:
        return {}
    rows = session.exec(
        select(EventMetadata).where(EventMetadata.pool_key == settings.pool_key, EventMetadata.event_id.in_(ids))
    ).all()
    return {row.event_id: row for row in rows}


def event_out(event: OnchainEvent, meta: EventMetadata | None, *, now: int, settings: Settings) -> EventOut:
    tz = settings.utc_offset_hours
    return EventOut(
        eventId=event.event_id,
        title=meta.title if meta else f"Sự kiện #{event.event_id}",
        description=meta.description if meta else "",
        location=meta.location if meta else "",
        bannerUrl=meta.banner_url if meta else None,
        hasMetadata=meta is not None,
        organizer=event.organizer,
        fundWallet=event.fund_wallet,
        checkInSigner=event.check_in_signer,
        depositAmount=format_units(event.deposit_amount),
        depositAmountRaw=str(event.deposit_amount),
        capacity=event.capacity,
        registrationDeadline=iso_time(event.registration_deadline, tz),
        startTime=iso_time(event.start_time, tz),
        endTime=iso_time(event.end_time, tz),
        checkInStart=iso_time(event.check_in_start, tz),
        checkInEnd=iso_time(event.check_in_end, tz),
        registrationDeadlineUnix=event.registration_deadline,
        startTimeUnix=event.start_time,
        endTimeUnix=event.end_time,
        checkInStartUnix=event.check_in_start,
        checkInEndUnix=event.check_in_end,
        qrTtlSeconds=event.qr_ttl_seconds,
        noShowRule=event.no_show_rule,
        status=event.status,
        displayStatus=display_status(
            status=event.status,
            now=now,
            registration_deadline=event.registration_deadline,
            check_in_end=event.check_in_end,
            end_time=event.end_time,
            registered=event.registered_count,
            capacity=event.capacity,
        ),
        registeredCount=event.registered_count,
        checkedInCount=event.checked_in_count,
        seatsLeft=max(event.capacity - event.registered_count, 0),
    )


def stats_out(event: OnchainEvent, *, now: int) -> StatsOut:
    registered = event.registered_count
    checked_in = event.checked_in_count
    not_checked_in = max(registered - checked_in, 0)
    check_in_over = event.status == "FINALIZED" or (event.status == "OPEN" and now > event.check_in_end)
    deposited = registered * event.deposit_amount
    refunded = checked_in * event.deposit_amount  # hoàn ngay lúc check-in
    return StatsOut(
        eventId=event.event_id,
        status=event.status,
        capacity=event.capacity,
        registeredCount=registered,
        checkedInCount=checked_in,
        notCheckedInCount=not_checked_in,
        noShowCount=not_checked_in if check_in_over else None,
        claimedCount=event.claimed_count,
        checkInRatePercent=round(checked_in * 100 / registered) if registered else 0,
        totalDeposited=format_units(deposited),
        totalDepositedRaw=str(deposited),
        totalRefunded=format_units(refunded),
        totalRefundedRaw=str(refunded),
        noShowPool=format_units(event.no_show_pool),
        noShowPoolRaw=str(event.no_show_pool),
        sharePerAttendee=format_units(event.share_per_attendee),
        sharePerAttendeeRaw=str(event.share_per_attendee),
    )


def proof_out(proof: CheckInProof, *, settings: Settings, reused: bool) -> ProofOut:
    query = urlencode(
        {
            "eventId": proof.event_id,
            "attendee": proof.attendee,
            "nonce": proof.nonce,
            "deadline": proof.deadline,
            "signature": proof.signature,
        }
    )
    return ProofOut(
        eventId=proof.event_id,
        attendee=proof.attendee,
        nonce=proof.nonce,
        deadline=proof.deadline,
        deadlineIso=iso_time(proof.deadline, settings.utc_offset_hours),
        signature=proof.signature,
        signer=proof.signer,
        chainId=settings.chain_id,
        verifyingContract=settings.verifying_contract,
        checkInUrl=f"{settings.frontend_url}/checkin?{query}",
        reused=reused,
    )


def latest_proof(session: Session, settings: Settings, event_id: int, attendee: str) -> CheckInProof | None:
    return session.exec(
        select(CheckInProof)
        .where(
            CheckInProof.pool_key == settings.pool_key,
            CheckInProof.event_id == event_id,
            CheckInProof.attendee == attendee,
        )
        .order_by(CheckInProof.id.desc())
    ).first()
