"""
Integração com o Gmail (somente leitura) via OAuth2, usando o token broker do Rails.
"""

import asyncio
from datetime import datetime, timezone

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

from core.context import get_current_instance
from core.logger import bot_logger
from integrations.rails_client import get_token_sync

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]


def _load_creds() -> Credentials:
    instance = get_current_instance()
    instance_id = instance.get("id", "__global__")
    try:
        token_data = get_token_sync("google_drive", instance_id=instance_id)
    except FileNotFoundError:
        token_data = get_token_sync("google_drive")
    return Credentials.from_authorized_user_info(token_data, SCOPES)


def _build_service():
    creds = _load_creds()
    return build("gmail", "v1", credentials=creds, cache_discovery=False)


def _header(headers: list[dict], name: str) -> str:
    for h in headers:
        if h.get("name", "").lower() == name.lower():
            return h.get("value", "")
    return ""


def _fetch_recent_sync(hours: int, max_results: int) -> list[dict]:
    service = _build_service()

    after_ts = int(datetime.now(timezone.utc).timestamp() - hours * 3600)
    query = f"in:inbox after:{after_ts}"

    listing = service.users().messages().list(
        userId="me", q=query, maxResults=max_results
    ).execute()
    message_ids = listing.get("messages", [])

    emails: list[dict] = []
    for ref in message_ids:
        msg = service.users().messages().get(
            userId="me",
            id=ref["id"],
            format="metadata",
            metadataHeaders=["From", "Subject", "Date"],
        ).execute()

        payload = msg.get("payload", {})
        headers = payload.get("headers", [])
        label_ids = msg.get("labelIds", [])

        emails.append({
            "id": msg.get("id", ""),
            "from": _header(headers, "From"),
            "subject": _header(headers, "Subject") or "(sem assunto)",
            "date": _header(headers, "Date"),
            "snippet": msg.get("snippet", ""),
            "unread": "UNREAD" in label_ids,
        })

    bot_logger.info(f"[GMAIL] {len(emails)} e-mail(s) recuperado(s) das últimas {hours}h")
    return emails


async def fetch_recent_emails(hours: int = 24, max_results: int = 40) -> list[dict]:
    return await asyncio.to_thread(_fetch_recent_sync, hours, max_results)
