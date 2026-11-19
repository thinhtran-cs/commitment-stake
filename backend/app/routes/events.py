from __future__ import annotations

from typing import Annotated

from eth_utils import is_address, to_checksum_address
from fastapi import APIRouter, Path, Query, Response

from app.database import EventMetadata
from app.deps import ChainDep, CurrentAddress, SessionDep, SettingsDep, server_now
from app.errors import ApiError
from app.schemas import AttendeeOut, EventOut, MetadataIn, StatsOut
from app.services.chain import ChainReader, OnchainEvent
from app.views import event_out, load_metadata, stats_out

router = APIRouter(prefix="/events", tags=["events"])

EventIdPath = Annotated[int, Path(ge=1, description="eventId trên contract (bắt đầu từ 1)")]


def _require_event(chain: ChainReader, event_id: int) -> OnchainEvent:
    event = chain.get_event(event_id)
    if event is None:
        raise ApiError(404, "EVENT_NOT_FOUND", f"Không có sự kiện #{event_id} trên contract.")
    return event


@router.get("", response_model=list[EventOut], summary="Danh sách sự kiện (mới nhất trước)")
def list_events(
    chain: ChainDep,
    session: SessionDep,
    settings: SettingsDep,
    organizer: Annotated[str | None, Query(description="Chỉ lấy sự kiện của ví này")] = None,
) -> list[EventOut]:
    events = chain.list_events()
    if organizer:
        if not is_address(organizer):
            raise ApiError(400, "INVALID_ADDRESS", "Địa chỉ organizer không hợp lệ.")
        wanted = to_checksum_address(organizer)
        events = [e for e in events if e.organizer == wanted]
    metadata = load_metadata(session, settings, (e.event_id for e in events))
    now = chain.block_time()
    return [event_out(e, metadata.get(e.event_id), now=now, settings=settings) for e in reversed(events)]


@router.get("/{event_id}", response_model=EventOut, summary="Chi tiết một sự kiện")
def get_event(event_id: EventIdPath, chain: ChainDep, session: SessionDep, settings: SettingsDep) -> EventOut:
    event = _require_event(chain, event_id)
    metadata = load_metadata(session, settings, [event_id])
    return event_out(event, metadata.get(event_id), now=chain.block_time(), settings=settings)


@router.get("/{event_id}/stats", response_model=StatsOut, summary="Số liệu đọc từ biến đếm của contract")
def get_stats(event_id: EventIdPath, chain: ChainDep) -> StatsOut:
    return stats_out(_require_event(chain, event_id), now=chain.block_time())


@router.get("/{event_id}/attendees", response_model=list[AttendeeOut], summary="Ví đã đăng ký và trạng thái vé")
def get_attendees(event_id: EventIdPath, chain: ChainDep) -> list[AttendeeOut]:
    _require_event(chain, event_id)
    result = []
    for address in chain.attendees(event_id):
        ticket = chain.ticket_of(event_id, address)
        result.append(AttendeeOut(address=address, status=ticket.status, claimed=ticket.claimed))
    return result


@router.post("/metadata", response_model=EventOut, summary="Lưu mô tả sự kiện (chỉ organizer của sự kiện)")
def save_metadata(
    body: MetadataIn,
    caller: CurrentAddress,
    chain: ChainDep,
    session: SessionDep,
    settings: SettingsDep,
    response: Response,
) -> EventOut:
    event = _require_event(chain, body.eventId)
    if event.organizer != caller:
        raise ApiError(403, "NOT_EVENT_ORGANIZER", "Chỉ organizer của sự kiện này mới được sửa mô tả.")

    record = session.get(EventMetadata, (settings.pool_key, body.eventId))
    created = record is None
    if record is None:
        record = EventMetadata(pool_key=settings.pool_key, event_id=body.eventId, title=body.title, updated_by=caller,
                               updated_at=server_now())
    record.title = body.title
    record.description = body.description
    record.location = body.location
    record.banner_url = body.bannerUrl
    record.updated_by = caller
    record.updated_at = server_now()
    session.add(record)
    session.commit()
    session.refresh(record)
    response.status_code = 201 if created else 200
    return event_out(event, record, now=chain.block_time(), settings=settings)
