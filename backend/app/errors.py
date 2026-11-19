"""Định dạng lỗi chung: {"error": {"code": "...", "message": "..."}}.

`code` cố định để frontend đổi thành câu dễ hiểu; `message` là giải thích tiếng Việt.
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.services.chain import ChainError


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content={"error": {"code": exc.code, "message": exc.message}})

    @app.exception_handler(ChainError)
    async def _chain_error(_: Request, exc: ChainError) -> JSONResponse:
        # Không bịa số liệu khi không đọc được blockchain: báo lỗi rõ ràng.
        return JSONResponse(
            status_code=503,
            content={"error": {"code": "CHAIN_UNAVAILABLE", "message": f"Không đọc được dữ liệu on-chain: {exc}"}},
        )
