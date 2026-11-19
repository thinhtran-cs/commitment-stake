"""Fixture dùng chung. Test không đọc backend/.env và không gọi mạng."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pytest
from eth_account import Account
from eth_account.messages import encode_defunct
from eth_account.signers.local import LocalAccount
from fastapi.testclient import TestClient

from app.config import Settings
from app.factory import create_app
from app.services.chain import MockChain

T0 = 1_795_000_000  # mốc thời gian cố định cho test (Unix giây)


@dataclass
class World:
    client: TestClient
    chain: MockChain
    settings: Settings
    signer: LocalAccount
    admin: LocalAccount
    organizer: LocalAccount
    other_organizer: LocalAccount
    attendee: LocalAccount
    stranger: LocalAccount
    open_event: int  # đang trong giờ check-in

    def login(self, account: LocalAccount) -> str:
        challenge = self.client.get("/auth/challenge", params={"address": account.address}).json()
        signature = account.sign_message(encode_defunct(text=challenge["message"])).signature.to_0x_hex()
        response = self.client.post(
            "/auth/verify", json={"address": account.address, "nonce": challenge["nonce"], "signature": signature}
        )
        assert response.status_code == 200, response.text
        return response.json()["token"]

    def auth(self, account: LocalAccount) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.login(account)}"}

    def add_event(self, **overrides) -> int:
        fields = dict(
            organizer=self.organizer.address,
            fund_wallet=self.admin.address,
            check_in_signer=self.signer.address,
            registration_deadline=T0 - 3600,
            start_time=T0 - 600,
            end_time=T0 + 3 * 3600,
            check_in_start=T0 - 600,
            check_in_end=T0 + 3600,
            qr_ttl_seconds=600,
            capacity=10,
            deposit_amount=3_000_000,
        )
        fields.update(overrides)
        return self.chain.add_event(**fields)


def make_settings(tmp_path: Path, signer: LocalAccount, **overrides) -> Settings:
    values = dict(
        chain_mode="mock",
        signer_private_key=signer.key.to_0x_hex(),
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        frontend_url="http://localhost:5173",
    )
    values.update(overrides)
    return Settings(**values)


@pytest.fixture
def world(tmp_path: Path) -> World:
    accounts = [Account.create() for _ in range(7)]
    signer, admin, organizer, other_organizer, attendee, stranger, _ = accounts
    chain = MockChain(owner=admin.address, clock=lambda: T0)
    chain.set_organizer(organizer.address)
    chain.set_organizer(other_organizer.address)
    settings = make_settings(tmp_path, signer)
    client = TestClient(create_app(settings, chain))
    w = World(client, chain, settings, signer, admin, organizer, other_organizer, attendee, stranger, 0)
    w.open_event = w.add_event()
    chain.set_ticket(w.open_event, attendee.address, "REGISTERED")
    return w
