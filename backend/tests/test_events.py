from __future__ import annotations

from tests.conftest import T0


def test_health_and_config(world):
    assert world.client.get("/health").json() == {"status": "ok", "mode": "mock"}
    cfg = world.client.get("/config").json()
    assert cfg["checkInSignerAddress"] == world.signer.address
    assert cfg["eip712Domain"]["name"] == "CommitmentStake" and cfg["eip712Domain"]["version"] == "1"
    assert cfg["chainId"] == 43113 and cfg["usdcDecimals"] == 6
    assert cfg["checkInTypeString"] == "CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)"


def test_event_shape_matches_the_agreed_schema(world):
    e = world.client.get(f"/events/{world.open_event}").json()
    assert e["eventId"] == world.open_event
    assert e["depositAmount"] == "3.00" and e["depositAmountRaw"] == "3000000"
    assert e["checkInEnd"].endswith("+07:00") and e["checkInEndUnix"] == T0 + 3600
    assert e["noShowRule"] == "ATTENDEE_SPLIT" and e["status"] == "OPEN"
    assert e["hasMetadata"] is False and e["title"] == f"Sự kiện #{world.open_event}"
    assert e["registeredCount"] == 1 and e["seatsLeft"] == 9
    for key in ("organizer", "fundWallet", "checkInSigner", "qrTtlSeconds", "capacity", "registrationDeadline",
                "startTime", "endTime", "checkInStart", "displayStatus", "checkedInCount"):
        assert key in e


def test_list_is_newest_first_and_filters_by_organizer(world):
    second = world.add_event(organizer=world.other_organizer.address)
    ids = [e["eventId"] for e in world.client.get("/events").json()]
    assert ids == [second, world.open_event]
    mine = world.client.get("/events", params={"organizer": world.other_organizer.address.lower()}).json()
    assert [e["eventId"] for e in mine] == [second]
    assert world.client.get("/events", params={"organizer": "abc"}).status_code == 400


def test_unknown_event_is_404(world):
    for path in ("/events/99", "/events/99/stats", "/events/99/attendees"):
        r = world.client.get(path)
        assert r.status_code == 404 and r.json()["error"]["code"] == "EVENT_NOT_FOUND"
    assert world.client.get("/events/0").status_code == 422


def test_display_status(world):
    def status_of(event_id):
        return world.client.get(f"/events/{event_id}").json()["displayStatus"]

    upcoming = world.add_event(registration_deadline=T0 + 100, start_time=T0 + 200, end_time=T0 + 900,
                               check_in_start=T0 + 200, check_in_end=T0 + 800)
    full = world.add_event(registration_deadline=T0 + 100, start_time=T0 + 200, end_time=T0 + 900,
                           check_in_start=T0 + 200, check_in_end=T0 + 800, capacity=1)
    world.chain.set_ticket(full, world.stranger.address, "REGISTERED")
    ended = world.add_event(registration_deadline=T0 - 900, start_time=T0 - 800, end_time=T0 - 10,
                            check_in_start=T0 - 800, check_in_end=T0 - 100)
    finalized = world.add_event(status="FINALIZED")
    cancelled = world.add_event(status="CANCELLED")
    assert status_of(upcoming) == "open"
    assert status_of(world.open_event) == "closed"  # đã hết hạn đăng ký nhưng chưa xong
    assert status_of(full) == "closed"
    assert status_of(ended) == "ended"
    assert status_of(finalized) == "ended"
    assert status_of(cancelled) == "cancelled"


def test_stats_from_contract_counters(world):
    world.chain.set_ticket(world.open_event, world.stranger.address, "CHECKED_IN")
    s = world.client.get(f"/events/{world.open_event}/stats").json()
    assert s["registeredCount"] == 2 and s["checkedInCount"] == 1 and s["notCheckedInCount"] == 1
    assert s["noShowCount"] is None  # chưa hết giờ check-in
    assert s["totalDepositedRaw"] == "6000000" and s["totalRefunded"] == "3.00"
    assert s["checkInRatePercent"] == 50

    world.chain.time_offset = 7200
    assert world.client.get(f"/events/{world.open_event}/stats").json()["noShowCount"] == 1


def test_attendees(world):
    world.chain.set_ticket(world.open_event, world.stranger.address, "CHECKED_IN", claimed=True)
    rows = world.client.get(f"/events/{world.open_event}/attendees").json()
    assert rows == [
        {"address": world.attendee.address, "status": "REGISTERED", "claimed": False},
        {"address": world.stranger.address, "status": "CHECKED_IN", "claimed": True},
    ]


def test_metadata_requires_login_and_ownership(world):
    body = {"eventId": world.open_event, "title": "AI Workshop", "location": "VNU"}
    assert world.client.post("/events/metadata", json=body).status_code == 401
    r = world.client.post("/events/metadata", json=body, headers=world.auth(world.other_organizer))
    assert r.status_code == 403 and r.json()["error"]["code"] == "NOT_EVENT_ORGANIZER"
    r = world.client.post("/events/metadata", json={**body, "eventId": 99}, headers=world.auth(world.organizer))
    assert r.status_code == 404


def test_metadata_create_then_update(world):
    headers = world.auth(world.organizer)
    body = {"eventId": world.open_event, "title": "  AI Workshop ", "description": "Mô tả", "location": "VNU",
            "bannerUrl": "https://example.com/a.png"}
    r = world.client.post("/events/metadata", json=body, headers=headers)
    assert r.status_code == 201
    assert r.json()["title"] == "AI Workshop" and r.json()["hasMetadata"] is True
    r = world.client.post("/events/metadata", json={**body, "title": "AI Workshop 2", "bannerUrl": ""}, headers=headers)
    assert r.status_code == 200
    detail = world.client.get(f"/events/{world.open_event}").json()
    assert detail["title"] == "AI Workshop 2" and detail["bannerUrl"] is None and detail["description"] == "Mô tả"


def test_metadata_validation(world):
    headers = world.auth(world.organizer)
    for bad in ({"title": "   "}, {"title": "x" * 121}, {"title": "ok", "bannerUrl": "http://insecure.example"},
                {"title": "ok", "bannerUrl": "javascript:alert(1)"}):
        r = world.client.post("/events/metadata", json={"eventId": world.open_event, **bad}, headers=headers)
        assert r.status_code == 422, bad


def test_metadata_is_scoped_to_the_pool_deployment(world, tmp_path):
    """Metadata của bản deploy cũ không được gắn nhầm cho eventId trùng số ở bản deploy mới."""
    from dataclasses import replace

    from sqlmodel import Session

    from app.database import EventMetadata
    from app.views import load_metadata

    engine = world.client.app.state.engine
    old = replace(world.settings, chain_mode="rpc", pool_address="0x1111111111111111111111111111111111111111")
    new = replace(world.settings, chain_mode="rpc", pool_address="0x2222222222222222222222222222222222222222")
    with Session(engine) as session:
        session.add(EventMetadata(pool_key=old.pool_key, event_id=1, title="Bản cũ", updated_by="x", updated_at=0))
        session.commit()
        assert load_metadata(session, old, [1])[1].title == "Bản cũ"
        assert load_metadata(session, new, [1]) == {}


def test_metadata_seed_file_fills_only_missing_events(tmp_path, world):
    """METADATA_SEED_FILE: nạp mô tả khi database trống, không đè bản organizer đã sửa."""
    import json
    from dataclasses import replace

    from fastapi.testclient import TestClient

    from app.factory import create_app

    world.client.post("/events/metadata", json={"eventId": world.open_event, "title": "Bản organizer sửa"},
                      headers=world.auth(world.organizer))
    second = world.add_event()
    seed = tmp_path / "seed.json"
    seed.write_text(json.dumps([{"eventId": world.open_event, "title": "Từ file"},
                                {"eventId": second, "title": "Sự kiện 2 từ file", "location": "VNU"}]))
    client = TestClient(create_app(replace(world.settings, metadata_seed_file=seed), world.chain))
    assert client.get(f"/events/{world.open_event}").json()["title"] == "Bản organizer sửa"
    assert client.get(f"/events/{second}").json()["title"] == "Sự kiện 2 từ file"
