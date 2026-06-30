import os

from fastapi import Header, HTTPException


_BOT_API_KEY = os.getenv("BOT_API_KEY", "").strip()


async def verify_bot_api_key(x_api_key: str | None = Header(default=None, alias="x-api-key")) -> None:
    """
    Protege rotas administrativas expostas publicamente.

    Se BOT_API_KEY não estiver configurada, a proteção fica desabilitada para
    facilitar desenvolvimento local.
    """
    if not _BOT_API_KEY:
        return

    if x_api_key != _BOT_API_KEY:
        raise HTTPException(status_code=403, detail="Forbidden")
