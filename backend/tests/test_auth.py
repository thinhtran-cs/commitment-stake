from __future__ import annotations

from eth_account import Account
from eth_account.messages import encode_defunct

from app import deps


def _challenge(world, account):
    return world.client.get("/auth/challenge", params={"address": account.address}).json()


def _sign(account, message: str) -> str:
    return account.sign_message(encode_defunct(text=message)).signature.to_0x_hex()


def test_login_flow_and_me(world):
    headers = world.auth(world.organizer)
    me = world.client.get("/auth/me", headers=headers).json()
    assert me == {"address": world.organizer.address, "isOrganizer": True, "isAdmin": False}

    admin = world.client.get("/auth/me", headers=world.auth(world.admin)).json()
    assert admin["isAdmin"] is True and admin["isOrganizer"] is False

    stranger = world.client.get("/auth/me", headers=world.auth(world.stranger)).json()
    assert stranger["isOrganizer"] is False and stranger["isAdmin"] is False


def test_challenge_message_is_ascii_and_names_the_wallet(world):
    challenge = _challenge(world, world.attendee)
    assert challenge["message"].isascii()
    assert world.attendee.address in challenge["message"]
    assert "43113" in challenge["message"]


def test_lowercase_address_is_accepted(world):
    challenge = world.client.get("/auth/challenge", params={"address": world.attendee.address.lower()}).json()
    assert challenge["address"] == world.attendee.address
    signature = _sign(world.attendee, challenge["message"])
    r = world.client.post("/auth/verify", json={"address": world.attendee.address.lower(),
                                                "nonce": challenge["nonce"], "signature": signature})
    assert r.status_code == 200


def test_invalid_address(world):
    r = world.client.get("/auth/challenge", params={"address": "0x123"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_ADDRESS"


def test_signature_from_another_wallet_is_rejected(world):
    challenge = _challenge(world, world.organizer)
    signature = _sign(world.stranger, challenge["message"])
    r = world.client.post("/auth/verify", json={"address": world.organizer.address, "nonce": challenge["nonce"],
                                                "signature": signature})
    assert r.status_code == 401 and r.json()["error"]["code"] == "BAD_SIGNATURE"


def test_challenge_cannot_be_reused(world):
    challenge = _challenge(world, world.organizer)
    body = {"address": world.organizer.address, "nonce": challenge["nonce"],
            "signature": _sign(world.organizer, challenge["message"])}
    assert world.client.post("/auth/verify", json=body).status_code == 200
    r = world.client.post("/auth/verify", json=body)
    assert r.status_code == 401 and r.json()["error"]["code"] == "CHALLENGE_USED"


def test_challenge_for_other_address_is_rejected(world):
    challenge = _challenge(world, world.organizer)
    body = {"address": world.stranger.address, "nonce": challenge["nonce"],
            "signature": _sign(world.stranger, challenge["message"])}
    r = world.client.post("/auth/verify", json=body)
    assert r.status_code == 401 and r.json()["error"]["code"] == "CHALLENGE_NOT_FOUND"


def test_expired_challenge(world, monkeypatch):
    challenge = _challenge(world, world.organizer)
    real_now = deps.server_now()
    monkeypatch.setattr("app.routes.auth.server_now", lambda: real_now + 3600)
    body = {"address": world.organizer.address, "nonce": challenge["nonce"],
            "signature": _sign(world.organizer, challenge["message"])}
    r = world.client.post("/auth/verify", json=body)
    assert r.status_code == 401 and r.json()["error"]["code"] == "CHALLENGE_EXPIRED"


def test_signature_with_v_0_or_1_is_accepted(world):
    """Một số ví trả v = 0/1 thay vì 27/28."""
    challenge = _challenge(world, world.organizer)
    raw = bytearray(bytes.fromhex(_sign(world.organizer, challenge["message"])[2:]))
    raw[64] -= 27
    body = {"address": world.organizer.address, "nonce": challenge["nonce"], "signature": "0x" + raw.hex()}
    assert world.client.post("/auth/verify", json=body).status_code == 200


def test_malformed_signature_is_422(world):
    challenge = _challenge(world, world.organizer)
    body = {"address": world.organizer.address, "nonce": challenge["nonce"], "signature": "0x1234"}
    assert world.client.post("/auth/verify", json=body).status_code == 422


def test_missing_or_bad_token(world):
    assert world.client.get("/auth/me").status_code == 401
    r = world.client.get("/auth/me", headers={"Authorization": "Bearer nope"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "NOT_AUTHENTICATED"


def test_expired_token(world, monkeypatch):
    headers = world.auth(world.organizer)
    real_now = deps.server_now()
    monkeypatch.setattr("app.deps.server_now", lambda: real_now + world.settings.auth_token_ttl_seconds + 10)
    assert world.client.get("/auth/me", headers=headers).status_code == 401


def test_logout_revokes_token(world):
    headers = world.auth(world.organizer)
    assert world.client.post("/auth/logout", headers=headers).status_code == 204
    assert world.client.get("/auth/me", headers=headers).status_code == 401


def test_token_is_stored_hashed(world):
    from sqlmodel import Session, select

    from app.database import AuthSession

    token = world.login(world.organizer)
    with Session(world.client.app.state.engine) as session:
        rows = session.exec(select(AuthSession)).all()
    assert rows and all(row.token_hash != token for row in rows)


def test_fresh_account_helper_sanity():
    acct = Account.create()
    assert acct.address.startswith("0x")
