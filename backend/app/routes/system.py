from __future__ import annotations

from fastapi import APIRouter

from app.deps import ChainDep, SettingsDep, SignerDep
from app.schemas import ConfigOut, Eip712DomainOut, HealthOut
from app.formatting import USDC_DECIMALS
from app.services.qr_signing import CHECKIN_TYPE_STRING, DOMAIN_NAME, DOMAIN_VERSION

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthOut, summary="Backend còn chạy không")
def health(settings: SettingsDep) -> HealthOut:
    return HealthOut(status="ok", mode=settings.chain_mode)


@router.get("/config", response_model=ConfigOut, summary="Thông tin công khai frontend cần")
def config(settings: SettingsDep, chain: ChainDep, signer: SignerDep) -> ConfigOut:
    """Frontend dùng `checkInSignerAddress` làm tham số checkInSigner khi gọi createEvent."""
    return ConfigOut(
        mode=settings.chain_mode,
        chainId=settings.chain_id,
        explorerUrl=settings.explorer_url,
        commitmentPoolAddress=settings.pool_address,
        mockUsdcAddress=settings.usdc_address,
        checkInSignerAddress=signer.address if signer else None,
        usdcDecimals=USDC_DECIMALS,
        eip712Domain=Eip712DomainOut(
            name=DOMAIN_NAME,
            version=DOMAIN_VERSION,
            chainId=settings.chain_id,
            verifyingContract=settings.verifying_contract,
        ),
        checkInTypeString=CHECKIN_TYPE_STRING,
        abiSource=getattr(chain, "abi_source", None),
    )
