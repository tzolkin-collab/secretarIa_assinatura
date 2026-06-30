"""
Resumo inteligente de e-mails.
"""

import json

from core.logger import bot_logger
from integrations.gmail_client import fetch_recent_emails
from integrations.gemini_client import get_model

_CLASSIFY_PROMPT = """Você classifica e-mails da caixa de entrada da Gabriela, uma executiva.
Para cada e-mail da lista, escolha UMA categoria:

- "responder"   — propostas comerciais, negócios, clientes, parceiros, ou qualquer
                 e-mail que dependa de uma resposta/decisão/ação da Gabriela.
- "informativo" — notificações úteis, confirmações, recibos, atualizações de sistema:
                 bom saber, mas NÃO exige resposta dela.
- "marketing"   — newsletters, mailing, promoções, propaganda, automações de marketing.

Na dúvida entre "responder" e "informativo", só use "responder" se houver uma
expectativa real de resposta da Gabriela.

Retorne SOMENTE um JSON array, um objeto por e-mail, NA MESMA ORDEM da entrada:
[{"i": 0, "categoria": "responder", "motivo": "<no máximo 8 palavras>"}, ...]

E-mails:
"""


def _short_sender(raw_from: str) -> str:
    raw_from = (raw_from or "").strip()
    if "<" in raw_from:
        name = raw_from.split("<", 1)[0].strip().strip('"')
        if name:
            return name
        return raw_from.split("<", 1)[1].rstrip(">").strip()
    return raw_from


def _strip_code_fence(raw: str) -> str:
    raw = (raw or "").strip()
    if raw.startswith("```json"):
        raw = raw[7:]
    if raw.startswith("```"):
        raw = raw[3:]
    if raw.endswith("```"):
        raw = raw[:-3]
    return raw.strip()


async def _classify_emails(emails: list[dict]) -> list[dict]:
    model = get_model()
    if not model:
        for e in emails:
            e["categoria"] = "informativo"
            e["motivo"] = ""
        return emails

    compact = [
        {"i": idx, "de": _short_sender(e.get("from", "")), "assunto": e.get("subject", ""), "previa": (e.get("snippet", "") or "")[:200]}
        for idx, e in enumerate(emails)
    ]
    prompt = _CLASSIFY_PROMPT + json.dumps(compact, ensure_ascii=False)

    try:
        response = await model.generate_content_async(prompt)
        parsed = json.loads(_strip_code_fence(response.text))
        by_index = {item.get("i"): item for item in parsed if isinstance(item, dict)}
    except Exception as exc:
        bot_logger.warning(f"[EMAIL] Falha ao classificar e-mails via Gemini: {exc}")
        by_index = {}

    for idx, e in enumerate(emails):
        item = by_index.get(idx, {})
        categoria = item.get("categoria", "informativo")
        if categoria not in ("responder", "informativo", "marketing"):
            categoria = "informativo"
        e["categoria"] = categoria
        e["motivo"] = (item.get("motivo") or "").strip()

    return emails


def _format_digest(emails: list[dict], hours: int) -> str:
    janela = "24h" if hours == 24 else f"{hours}h"
    responder = [e for e in emails if e.get("categoria") == "responder"]
    informativo = [e for e in emails if e.get("categoria") == "informativo"]
    marketing = [e for e in emails if e.get("categoria") == "marketing"]

    lines = [f"📬 *Resumo de e-mails (últimas {janela})*", ""]

    if responder:
        lines.append(f"🔴 *Requer sua resposta ({len(responder)}):*")
        for e in responder:
            lines.append(f"• *{_short_sender(e.get('from', ''))}* — {e.get('subject', '(sem assunto)')}")
            motivo = (e.get("motivo") or "").strip()
            if motivo:
                lines.append(f"  ↳ {motivo}")
        lines.append("")
    else:
        lines.append("🔴 *Requer sua resposta:* nada por enquanto. 👍")
        lines.append("")

    if informativo:
        lines.append(f"🟡 *Informativos ({len(informativo)}):*")
        for e in informativo[:6]:
            lines.append(f"• {_short_sender(e.get('from', ''))} — {e.get('subject', '(sem assunto)')}")
        if len(informativo) > 6:
            lines.append(f"  …e mais {len(informativo) - 6}.")
        lines.append("")

    if marketing:
        lines.append(f"⚪ {len(marketing)} e-mail(s) de marketing/newsletter — ignorados.")

    return "\n".join(lines).strip()


async def build_email_digest(hours: int = 24) -> str:
    try:
        emails = await fetch_recent_emails(hours=hours)
    except FileNotFoundError:
        return (
            "Ainda não consigo acessar seu Gmail — falta autorizar o acesso. "
            "Conecte o Google (Drive) no dashboard para liberar."
        )
    except Exception as exc:
        bot_logger.exception(f"[EMAIL] Erro ao buscar e-mails: {exc}")
        msg = str(exc)
        if "insufficient" in msg.lower() or "scope" in msg.lower() or "403" in msg:
            return (
                "Preciso de uma nova autorização do Google que inclua o acesso ao Gmail. "
                "Reconecte o Google no dashboard (reautorizando)."
            )
        return "Não consegui acessar seus e-mails agora. Tenta de novo daqui a pouco."

    if not emails:
        janela = "24h" if hours == 24 else f"{hours}h"
        return f"📬 Nenhum e-mail novo na sua caixa nas últimas {janela}."

    await _classify_emails(emails)
    return _format_digest(emails, hours)

