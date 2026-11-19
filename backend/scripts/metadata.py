"""Xuất / nạp lại metadata sự kiện (tên, mô tả, địa điểm, banner).

Dùng khi deploy lại backend mà database bị xóa (gói miễn phí hay làm vậy).
Chạy trong thư mục backend/:
    python -m scripts.metadata export demo_metadata.json
    python -m scripts.metadata import demo_metadata.json
Metadata gắn với địa chỉ CommitmentPool đang cấu hình. Lệnh import ghi đè bản đang có.
Trên máy chủ không có shell: đặt METADATA_SEED_FILE=<file>, backend tự nạp sự kiện còn thiếu khi khởi động.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from sqlmodel import Session, select

from app.config import load_settings
from app.database import EventMetadata, init_db, make_engine
from app.seed import import_metadata, read_metadata_file


def main() -> int:
    if len(sys.argv) != 3 or sys.argv[1] not in {"export", "import"}:
        print(__doc__)
        return 1
    action, path = sys.argv[1], Path(sys.argv[2])
    settings = load_settings()
    engine = make_engine(settings.database_url)
    init_db(engine)
    with Session(engine) as session:
        if action == "export":
            rows = session.exec(select(EventMetadata).where(EventMetadata.pool_key == settings.pool_key)).all()
            data = [
                {"eventId": r.event_id, "title": r.title, "description": r.description, "location": r.location,
                 "bannerUrl": r.banner_url}
                for r in rows
            ]
            path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"Đã xuất {len(data)} sự kiện ra {path}")
            return 0

        count = import_metadata(session, settings, read_metadata_file(path), overwrite=True)
        print(f"Đã nạp {count} sự kiện cho pool {settings.pool_key}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
