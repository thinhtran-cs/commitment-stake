"""Dựng ứng dụng FastAPI. Tách khỏi main.py để test tự tạo app với cấu hình riêng."""

from __future__ import annotations

import logging

from eth_account import Account
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.config import Settings, load_settings
from app.database import init_db, make_engine
from app.errors import install_error_handlers
from app.mock_data import build_mock_chain, seed_mock_metadata
from app.seed import import_metadata, read_metadata_file
from app.routes import auth, checkin, events, system
from app.services.chain import ChainReader, RpcChain
from app.services.qr_signing import CheckInSigner
from app.services.rate_limit import SlidingWindowLimiter

log = logging.getLogger("commitment_stake")


def create_app(settings: Settings | None = None, chain: ChainReader | None = None) -> FastAPI:
    settings = settings or load_settings()

    signer: CheckInSigner | None = None
    if settings.signer_private_key:
        signer = CheckInSigner(settings.signer_private_key)
    elif settings.chain_mode == "mock":
        # Chỉ ở chế độ mock: tạo khóa tạm trong bộ nhớ, mất khi tắt backend.
        signer = CheckInSigner(Account.create().key.to_0x_hex())
        log.warning("Chế độ mock: dùng khóa ký check-in TẠM THỜI %s (không dùng được trên Fuji).", signer.address)
    else:
        log.warning("Chưa có QR_SIGNER_PRIVATE_KEY: /checkin/issue sẽ trả lỗi 503.")

    seed_demo_metadata = False
    if chain is None:
        if settings.chain_mode == "rpc":
            chain = RpcChain(settings)
        else:
            assert signer is not None
            chain = build_mock_chain(settings, signer.address)
            seed_demo_metadata = True

    engine = make_engine(settings.database_url)
    init_db(engine)
    if seed_demo_metadata:
        # Chỉ nạp mô tả mẫu khi chính factory dựng dữ liệu mock (không áp lên chain do test truyền vào).
        with Session(engine) as session:
            seed_mock_metadata(session, settings)
    if settings.metadata_seed_file is not None:
        if settings.metadata_seed_file.exists():
            with Session(engine) as session:
                count = import_metadata(session, settings, read_metadata_file(settings.metadata_seed_file),
                                        overwrite=False)
            log.info("Đã nạp %s sự kiện từ %s", count, settings.metadata_seed_file)
        else:
            log.warning("Không thấy METADATA_SEED_FILE %s", settings.metadata_seed_file)

    app = FastAPI(
        title="Commitment Stake API",
        version="1.0.0",
        description="Backend của Commitment Stake (UniHack 2026). Chế độ hiện tại: " + settings.chain_mode,
    )
    app.state.settings = settings
    app.state.chain = chain
    app.state.signer = signer
    app.state.engine = engine
    app.state.issue_limiter = SlidingWindowLimiter(settings.issue_rate_limit_per_minute, 60)

    # Dùng token trong header Authorization, không dùng cookie -> không cần allow_credentials.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )
    install_error_handlers(app)
    for router in (system.router, auth.router, events.router, checkin.router):
        app.include_router(router)
    return app
