"""Nạp metadata sự kiện từ file JSON (dùng khi database bị xóa sau mỗi lần deploy lại)."""

from __future__ import annotations

import json
import time
from pathlib import Path

from sqlmodel import Session

from app.config import Settings
from app.database import EventMetadata
from app.schemas import MetadataIn


def read_metadata_file(path: Path) -> list[MetadataIn]:
    return [MetadataIn(**item) for item in json.loads(path.read_text(encoding="utf-8"))]


def import_metadata(session: Session, settings: Settings, items: list[MetadataIn], *, overwrite: bool) -> int:
    """Trả về số sự kiện đã ghi. overwrite=False: chỉ thêm sự kiện chưa có, không đè bản organizer đã sửa."""
    written = 0
    for item in items:
        record = session.get(EventMetadata, (settings.pool_key, item.eventId))
        if record is not None and not overwrite:
            continue
        record = record or EventMetadata(
            pool_key=settings.pool_key, event_id=item.eventId, title=item.title, updated_by="import", updated_at=0
        )
        record.title, record.description, record.location = item.title, item.description, item.location
        record.banner_url, record.updated_by, record.updated_at = item.bannerUrl, "import", int(time.time())
        session.add(record)
        written += 1
    session.commit()
    return written
