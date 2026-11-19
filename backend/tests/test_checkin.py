from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from app.services import qr_signing as q
from tests.conftest import T0


def _issue(world, event_id=None, attendee=None, account=None):
    return world.client.post(
        "/checkin/issue",
        json={"eventId": event_id or world.open_event, "attendee": attendee or world.attendee.address},
        headers=world.auth(account or world.organizer),
    )


def _recover(world, proof) -> str:
    typed = q.build_typed_data(
        chain_id=proof["chainId"], verifying_contract=proof["verifyingContract"], event_id=proof["eventId"],
        attendee=proof["attendee"], nonce=int(proof["nonce"]), deadline=proof["deadline"],
    )
    return q.recover_signer(typed, proof["signature"])


def test_issue_happy_path(world):
    r = _issue(world)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["attendee"] == world.attendee.address and p["eventId"] == world.open_event
    assert isinstance(p["nonce"], str) and int(p["nonce"]) > 0  # chuỗi: JS không giữ được số > 2^53
    assert p["deadline"] == T0 + 600  # min(blockTime + TTL, checkInEnd)
    assert p["signer"] == world.signer.address == _recover(world, p)
    assert p["verifyingContract"] == world.settings.verifying_contract and p["chainId"] == 43113
    assert p["reused"] is False
    query = parse_qs(urlparse(p["checkInUrl"]).query)
    assert p["checkInUrl"].startswith("http://localhost:5173/checkin?")
    assert query["nonce"] == [p["nonce"]] and query["signature"] == [p["signature"]]
    assert query["deadline"] == [str(p["deadline"])] and query["attendee"] == [p["attendee"]]


def test_deadline_is_capped_by_check_in_end(world):
    event = world.add_event(check_in_end=T0 + 120)
    world.chain.set_ticket(event, world.attendee.address, "REGISTERED")
    assert _issue(world, event_id=event).json()["deadline"] == T0 + 120


def test_issue_is_idempotent_while_proof_is_fresh(world):
    first = _issue(world).json()
    second = _issue(world).json()
    assert second["reused"] is True and second["nonce"] == first["nonce"]
    world.chain.time_offset = 600 - 10  # còn dưới 30 giây -> ký mới
    third = _issue(world).json()
    assert third["reused"] is False and third["nonce"] != first["nonce"]


def test_only_the_event_organizer_can_issue(world):
    for account in (world.other_organizer, world.stranger, world.attendee):
        r = _issue(world, account=account)
        assert r.status_code == 403 and r.json()["error"]["code"] == "NOT_EVENT_ORGANIZER"
    r = world.client.post("/checkin/issue", json={"eventId": world.open_event, "attendee": world.attendee.address})
    assert r.status_code == 401


def test_revoked_organizer_still_runs_existing_event(world):
    """R-03: thu hồi quyền chỉ chặn tạo sự kiện mới, không đóng băng sự kiện cũ."""
    world.chain.set_organizer(world.organizer.address, False)
    assert _issue(world).status_code == 200


def test_ticket_state_checks(world):
    r = _issue(world, attendee=world.stranger.address)
    assert r.status_code == 409 and r.json()["error"]["code"] == "NOT_REGISTERED"
    world.chain.set_ticket(world.open_event, world.attendee.address, "CHECKED_IN")
    r = _issue(world)
    assert r.status_code == 409 and r.json()["error"]["code"] == "ALREADY_CHECKED_IN"
    world.chain.set_ticket(world.open_event, world.attendee.address, "CANCEL_REFUNDED")
    assert _issue(world).json()["error"]["code"] == "NOT_REGISTERED"


def test_time_window(world):
    world.chain.time_offset = -601
    assert _issue(world).json()["error"]["code"] == "CHECKIN_NOT_STARTED"
    world.chain.time_offset = 3600
    assert _issue(world).json()["error"]["code"] == "CHECKIN_CLOSED"
    world.chain.time_offset = 3600 - 5
    assert _issue(world).json()["error"]["code"] == "CHECKIN_CLOSING"


def test_event_must_be_open(world):
    world.chain.update_event(world.open_event, status="CANCELLED")
    r = _issue(world)
    assert r.status_code == 409 and r.json()["error"]["code"] == "EVENT_NOT_OPEN"


def test_signer_mismatch_is_caught_before_signing(world):
    event = world.add_event(check_in_signer=world.stranger.address)
    world.chain.set_ticket(event, world.attendee.address, "REGISTERED")
    r = _issue(world, event_id=event)
    assert r.status_code == 409 and r.json()["error"]["code"] == "SIGNER_MISMATCH"


def test_unknown_event_and_bad_input(world):
    assert _issue(world, event_id=99).status_code == 404
    r = world.client.post("/checkin/issue", json={"eventId": 1, "attendee": "nope"}, headers=world.auth(world.organizer))
    assert r.status_code == 422


def test_rate_limit(world):
    from app.services.rate_limit import SlidingWindowLimiter

    world.client.app.state.issue_limiter = SlidingWindowLimiter(2, 60)
    headers = world.auth(world.organizer)
    body = {"eventId": world.open_event, "attendee": world.attendee.address}
    codes = [world.client.post("/checkin/issue", json=body, headers=headers).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_missing_signer_returns_503(world):
    world.client.app.state.signer = None
    r = _issue(world)
    assert r.status_code == 503 and r.json()["error"]["code"] == "SIGNER_NOT_CONFIGURED"


def test_audit_log_is_written(world):
    from sqlmodel import Session, select

    from app.database import CheckInProof

    proof = _issue(world).json()
    with Session(world.client.app.state.engine) as session:
        rows = session.exec(select(CheckInProof)).all()
    assert len(rows) == 1
    assert rows[0].issued_by == world.organizer.address and rows[0].nonce == proof["nonce"]


def test_status_endpoint(world):
    params = {"eventId": world.open_event, "attendee": world.attendee.address.lower()}
    s = world.client.get("/checkin/status", params=params).json()
    assert s["ticketStatus"] == "REGISTERED" and s["proof"] is None and s["attendee"] == world.attendee.address

    proof = _issue(world).json()
    s = world.client.get("/checkin/status", params=params).json()
    assert s["proof"]["nonce"] == proof["nonce"]

    world.chain.time_offset = 601  # bằng chứng hết hạn
    assert world.client.get("/checkin/status", params=params).json()["proof"] is None

    world.chain.time_offset = 0
    world.chain.set_ticket(world.open_event, world.attendee.address, "CHECKED_IN")
    s = world.client.get("/checkin/status", params=params).json()
    assert s["ticketStatus"] == "CHECKED_IN" and s["proof"] is None

    assert world.client.get("/checkin/status", params={**params, "attendee": "x"}).status_code == 400
    assert world.client.get("/checkin/status", params={**params, "eventId": 99}).status_code == 404


def test_full_gate_flow(world):
    """Luồng C: đăng nhập organizer -> cấp QR -> attendee check-in (mô phỏng contract) -> không cấp lại."""
    proof = _issue(world).json()
    assert _recover(world, proof) == world.client.get("/config").json()["checkInSignerAddress"]
    world.chain.set_ticket(world.open_event, world.attendee.address, "CHECKED_IN")
    assert _issue(world).json()["error"]["code"] == "ALREADY_CHECKED_IN"
    stats = world.client.get(f"/events/{world.open_event}/stats").json()
    assert stats["checkedInCount"] == 1 and stats["totalRefundedRaw"] == "3000000"
