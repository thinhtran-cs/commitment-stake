from __future__ import annotations

import json

import pytest
from eth_account import Account

from app.config import BACKEND_DIR, ConfigError, Settings, load_settings
from app.formatting import format_units, iso_time
from app.services.rate_limit import SlidingWindowLimiter

POOL = "0x1111111111111111111111111111111111111111"


def _load(tmp_path, env=None, deployment=None):
    deployments = tmp_path / "fuji.json"
    deployments.write_text(json.dumps({"contracts": {"CommitmentPool": {"address": deployment}}}))
    return load_settings(environ=env or {}, env_file=None, deployments_file=deployments)


def test_auto_mode(tmp_path):
    assert _load(tmp_path).chain_mode == "mock"
    s = _load(tmp_path, deployment=POOL)
    assert s.chain_mode == "rpc" and s.pool_address == POOL and s.pool_key == POOL.lower()
    s = _load(tmp_path, env={"COMMITMENT_POOL_ADDRESS": "0x2222222222222222222222222222222222222222"}, deployment=POOL)
    assert s.pool_address.endswith("2222")  # biến môi trường được ưu tiên hơn shared/


def test_rpc_mode_needs_pool(tmp_path):
    with pytest.raises(ConfigError):
        _load(tmp_path, env={"CHAIN_MODE": "rpc"})


def test_bad_values(tmp_path):
    with pytest.raises(ConfigError):
        _load(tmp_path, env={"COMMITMENT_POOL_ADDRESS": "0x123"})
    with pytest.raises(ConfigError):
        _load(tmp_path, env={"CORS_ORIGINS": "*"})
    with pytest.raises(ConfigError) as info:
        _load(tmp_path, env={"QR_SIGNER_PRIVATE_KEY": "zz-not-a-key-zz"})
    assert "zz-not-a-key-zz" not in str(info.value)


def test_private_key_without_0x_and_repr_hides_it(tmp_path):
    key = Account.create().key.hex()
    s = _load(tmp_path, env={"QR_SIGNER_PRIVATE_KEY": key})
    assert s.signer_private_key == "0x" + key.removeprefix("0x")
    assert key.removeprefix("0x") not in repr(s)


def test_sqlite_path_is_relative_to_backend_dir(tmp_path):
    s = _load(tmp_path, env={"DATABASE_URL": "sqlite:///./x.db", "CHAIN_MODE": "mock"})
    assert s.database_url == f"sqlite:///{(BACKEND_DIR / 'x.db').resolve()}"


def test_cors_list(tmp_path):
    s = _load(tmp_path, env={"CORS_ORIGINS": "http://localhost:5173/, https://demo.example"})
    assert s.cors_origins == ("http://localhost:5173", "https://demo.example")
    assert _load(tmp_path).cors_origins == Settings.cors_origins


@pytest.mark.parametrize(
    "raw,text",
    [(3_000_000, "3.00"), (2_500_000, "2.50"), (2_500_001, "2.500001"), (0, "0.00"), (1, "0.000001"),
     (5_000_000_000_000, "5000000.00"), (750_000, "0.75")],
)
def test_format_units(raw, text):
    assert format_units(raw) == text


def test_iso_time():
    assert iso_time(1_795_000_000, 7) == "2026-11-18T18:06:40+07:00"


def test_rate_limiter_window():
    limiter = SlidingWindowLimiter(2, 60)
    assert limiter.allow("a", 0) and limiter.allow("a", 1) and not limiter.allow("a", 2)
    assert limiter.allow("b", 2)
    assert limiter.allow("a", 61)
