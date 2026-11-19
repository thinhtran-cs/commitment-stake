"""Cấu hình backend, đọc từ biến môi trường (và file backend/.env).

Địa chỉ contract lấy theo thứ tự: biến môi trường -> shared/deployments/fuji.json.
Nhờ vậy khi Như deploy lại và cập nhật shared/, backend tự dùng địa chỉ mới.
"""

from __future__ import annotations

import json
import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import dotenv_values
from eth_account import Account
from eth_utils import is_address, to_checksum_address

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
SHARED_DIR = REPO_DIR / "shared"
DEFAULT_DEPLOYMENTS_FILE = SHARED_DIR / "deployments" / "fuji.json"
DEFAULT_POOL_ABI_FILE = SHARED_DIR / "abi" / "CommitmentPool.json"

FUJI_CHAIN_ID = 43113
FUJI_RPC_URL = "https://api.avax-test.network/ext/bc/C/rpc"
FUJI_EXPLORER_URL = "https://explorer-test.avax.network/c-chain"

# Địa chỉ giả dùng làm verifyingContract ở chế độ mock (không phải contract thật).
MOCK_POOL_ADDRESS = "0x000000000000000000000000000000000000c0DE"
MOCK_POOL_KEY = "mock"


class ConfigError(RuntimeError):
    """Cấu hình sai. Thông báo không bao giờ chứa khóa bí mật."""


@dataclass(frozen=True)
class Settings:
    chain_id: int = FUJI_CHAIN_ID
    rpc_url: str = FUJI_RPC_URL
    explorer_url: str = FUJI_EXPLORER_URL
    # "rpc": đọc contract thật trên Fuji. "mock": dữ liệu giả trong bộ nhớ (khi chưa có contract).
    chain_mode: str = "mock"
    pool_address: str | None = None
    usdc_address: str | None = None
    pool_abi_file: Path = DEFAULT_POOL_ABI_FILE
    # repr=False để khóa không bao giờ lọt vào log hay thông báo lỗi.
    signer_private_key: str | None = field(default=None, repr=False)
    database_url: str = f"sqlite:///{BACKEND_DIR / 'commitment_stake.db'}"
    cors_origins: tuple[str, ...] = ("http://localhost:5173", "http://127.0.0.1:5173")
    frontend_url: str = "http://localhost:5173"
    auth_token_ttl_seconds: int = 12 * 3600
    auth_challenge_ttl_seconds: int = 300
    issue_rate_limit_per_minute: int = 60
    proof_reuse_min_seconds: int = 30
    utc_offset_hours: int = 7
    chain_cache_seconds: float = 3.0
    mock_organizers: tuple[str, ...] = ()
    metadata_seed_file: Path | None = None

    @property
    def pool_key(self) -> str:
        """Khóa phân biệt dữ liệu off-chain theo từng bản deploy của CommitmentPool.

        Mỗi lần deploy lại, eventId đếm lại từ 1. Gắn metadata với cả địa chỉ pool để
        mô tả của bản cũ không bị gán nhầm cho sự kiện của bản mới.
        """
        if self.chain_mode == "mock":
            return MOCK_POOL_KEY
        assert self.pool_address is not None
        return self.pool_address.lower()

    @property
    def verifying_contract(self) -> str:
        return self.pool_address if self.chain_mode == "rpc" else MOCK_POOL_ADDRESS


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


def _checksum(name: str, value: str | None) -> str | None:
    value = _clean(value)
    if value is None:
        return None
    if not is_address(value):
        raise ConfigError(f"{name} không phải địa chỉ hợp lệ: {value!r}")
    return to_checksum_address(value)


def _read_deployment(path: Path, contract: str) -> str | None:
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ConfigError(f"{path} không phải JSON hợp lệ: {exc}") from exc
    entry = (data.get("contracts") or {}).get(contract) or {}
    return entry.get("address")


def _resolve_sqlite_url(url: str) -> str:
    """Đường dẫn SQLite tương đối được tính từ thư mục backend/, không phụ thuộc chỗ chạy lệnh."""
    prefix = "sqlite:///"
    if url.startswith(prefix) and not url.startswith("sqlite:////"):
        raw = url[len(prefix):]
        if raw and raw != ":memory:" and not Path(raw).is_absolute():
            return prefix + str((BACKEND_DIR / raw).resolve())
    return url


def _normalize_private_key(value: str | None) -> str | None:
    value = _clean(value)
    if value is None:
        return None
    if not value.startswith("0x"):
        value = "0x" + value
    try:
        Account.from_key(value)
    except Exception as exc:  # noqa: BLE001 - không đưa giá trị khóa vào thông báo
        raise ConfigError("QR_SIGNER_PRIVATE_KEY không hợp lệ (cần 32 byte dạng hex).") from exc
    return value


def load_settings(
    environ: Mapping[str, str] | None = None,
    env_file: Path | None = BACKEND_DIR / ".env",
    deployments_file: Path = DEFAULT_DEPLOYMENTS_FILE,
) -> Settings:
    """Gộp backend/.env với biến môi trường của hệ thống (biến hệ thống được ưu tiên)."""
    values: dict[str, str] = {}
    if env_file is not None and env_file.exists():
        values.update({k: v for k, v in dotenv_values(env_file).items() if v is not None})
    values.update(os.environ if environ is None else environ)

    def get(name: str, default: str | None = None) -> str | None:
        return _clean(values.get(name)) or default

    chain_id = int(get("CHAIN_ID", str(FUJI_CHAIN_ID)))
    pool = _checksum("COMMITMENT_POOL_ADDRESS", get("COMMITMENT_POOL_ADDRESS"))
    if pool is None:
        pool = _checksum("CommitmentPool trong shared/deployments", _read_deployment(deployments_file, "CommitmentPool"))
    usdc = _checksum("MOCK_USDC_ADDRESS", get("MOCK_USDC_ADDRESS"))
    if usdc is None:
        usdc = _checksum("MockUSDC trong shared/deployments", _read_deployment(deployments_file, "MockUSDC"))

    mode = (get("CHAIN_MODE", "auto") or "auto").lower()
    if mode == "auto":
        mode = "rpc" if pool else "mock"
    if mode not in {"rpc", "mock"}:
        raise ConfigError("CHAIN_MODE chỉ nhận auto, rpc hoặc mock.")
    if mode == "rpc" and pool is None:
        raise ConfigError("CHAIN_MODE=rpc nhưng chưa có địa chỉ CommitmentPool (biến môi trường hoặc shared/).")

    default_db = "sqlite:///./commitment_stake.db" if mode == "rpc" else "sqlite:///./commitment_stake_mock.db"
    database_url = _resolve_sqlite_url(get("DATABASE_URL", default_db))
    if mode == "mock" and get("MOCK_DATABASE_URL"):
        database_url = _resolve_sqlite_url(get("MOCK_DATABASE_URL"))

    origins = tuple(o.strip().rstrip("/") for o in (get("CORS_ORIGINS", "") or "").split(",") if o.strip())
    if "*" in origins:
        raise ConfigError("CORS_ORIGINS không được dùng '*'; liệt kê đúng địa chỉ frontend.")

    abi_file = Path(get("POOL_ABI_FILE", str(DEFAULT_POOL_ABI_FILE)))
    mock_organizers = tuple(
        a for a in (_checksum("MOCK_ORGANIZERS", x) for x in (get("MOCK_ORGANIZERS", "") or "").split(",")) if a
    )

    return Settings(
        chain_id=chain_id,
        rpc_url=get("FUJI_RPC_URL", FUJI_RPC_URL),
        explorer_url=get("EXPLORER_URL", FUJI_EXPLORER_URL),
        chain_mode=mode,
        pool_address=pool,
        usdc_address=usdc,
        pool_abi_file=abi_file if abi_file.is_absolute() else (BACKEND_DIR / abi_file).resolve(),
        signer_private_key=_normalize_private_key(get("QR_SIGNER_PRIVATE_KEY")),
        database_url=database_url,
        cors_origins=origins or Settings.cors_origins,
        frontend_url=(get("FRONTEND_URL", "http://localhost:5173") or "").rstrip("/"),
        auth_token_ttl_seconds=int(get("AUTH_TOKEN_TTL_SECONDS", str(12 * 3600))),
        mock_organizers=mock_organizers,
        metadata_seed_file=_resolve_path(get("METADATA_SEED_FILE")),
    )


def _resolve_path(value: str | None) -> Path | None:
    if value is None:
        return None
    path = Path(value)
    return path if path.is_absolute() else (BACKEND_DIR / path).resolve()
