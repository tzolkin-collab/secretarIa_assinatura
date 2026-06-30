"""
Context store neutro compartilhado pelo runtime.

O store de contexto saiu de `automations/` para permitir a limpeza gradual do
legado sem quebrar as rotas e componentes que dependem de memória por
instância/conversa.
"""

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from integrations.postgres import get_pool

# Sentinela de scope_key para o escopo de instância (NULL quebraria o índice único).
_INSTANCE_KEY = "__instance__"


class ContextScopeError(ValueError):
    pass


def _scope_key(scope: str, conversation: str | None) -> str:
    if scope == "instance":
        return _INSTANCE_KEY
    if scope == "conversation":
        if not conversation:
            raise ContextScopeError("escopo 'conversation' exige um identificador de conversa")
        return conversation
    raise ContextScopeError(f"escopo inválido: '{scope}' (use 'conversation' ou 'instance')")


def _expires_at(ttl_seconds: int | None) -> datetime | None:
    if not ttl_seconds:
        return None
    return datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)


def _loads(value: Any) -> Any:
    return json.loads(value) if isinstance(value, str) else value


async def ctx_get(
    instance_id: str,
    scope: str,
    key: str,
    *,
    conversation: str | None = None,
    default: Any = None,
) -> Any:
    sk = _scope_key(scope, conversation)
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT value FROM bots.context_entries
            WHERE instance_id = $1 AND scope = $2 AND scope_key = $3 AND key = $4
              AND (expires_at IS NULL OR expires_at > NOW())
            """,
            instance_id,
            scope,
            sk,
            key,
        )
    return _loads(row["value"]) if row else default


async def ctx_set(
    instance_id: str,
    scope: str,
    key: str,
    value: Any,
    *,
    conversation: str | None = None,
    ttl_seconds: int | None = None,
) -> None:
    sk = _scope_key(scope, conversation)
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO bots.context_entries
                (instance_id, scope, scope_key, key, value, expires_at, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW(), NOW())
            ON CONFLICT (instance_id, scope, scope_key, key) DO UPDATE
            SET value = $5::jsonb, expires_at = $6, updated_at = NOW()
            """,
            instance_id,
            scope,
            sk,
            key,
            json.dumps(value),
            _expires_at(ttl_seconds),
        )


async def ctx_delete(
    instance_id: str,
    scope: str,
    key: str,
    *,
    conversation: str | None = None,
) -> bool:
    sk = _scope_key(scope, conversation)
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await conn.execute(
            """
            DELETE FROM bots.context_entries
            WHERE instance_id = $1 AND scope = $2 AND scope_key = $3 AND key = $4
            """,
            instance_id,
            scope,
            sk,
            key,
        )
    return result.split()[-1] != "0"


async def ctx_all(
    instance_id: str,
    scope: str,
    *,
    conversation: str | None = None,
) -> dict[str, Any]:
    """Todas as chaves não expiradas de um escopo."""
    sk = _scope_key(scope, conversation)
    pool = await get_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT key, value FROM bots.context_entries
            WHERE instance_id = $1 AND scope = $2 AND scope_key = $3
              AND (expires_at IS NULL OR expires_at > NOW())
            ORDER BY key
            """,
            instance_id,
            scope,
            sk,
        )
    return {r["key"]: _loads(r["value"]) for r in rows}


async def ctx_update(
    instance_id: str,
    scope: str,
    key: str,
    mutate: Callable[[Any], Any],
    *,
    conversation: str | None = None,
    default: Any = None,
    ttl_seconds: int | None = None,
) -> Any:
    """Aplica `mutate(valor_atual) -> novo_valor` sob lock de linha."""
    sk = _scope_key(scope, conversation)
    pool = await get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            row = await conn.fetchrow(
                """
                SELECT value, (expires_at IS NOT NULL AND expires_at <= NOW()) AS expired
                FROM bots.context_entries
                WHERE instance_id = $1 AND scope = $2 AND scope_key = $3 AND key = $4
                FOR UPDATE
                """,
                instance_id,
                scope,
                sk,
                key,
            )
            current = default if (row is None or row["expired"]) else _loads(row["value"])
            new_value = mutate(current)
            await conn.execute(
                """
                INSERT INTO bots.context_entries
                    (instance_id, scope, scope_key, key, value, expires_at, created_at, updated_at)
                VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW(), NOW())
                ON CONFLICT (instance_id, scope, scope_key, key) DO UPDATE
                SET value = $5::jsonb, expires_at = $6, updated_at = NOW()
                """,
                instance_id,
                scope,
                sk,
                key,
                json.dumps(new_value),
                _expires_at(ttl_seconds),
            )
    return new_value


async def gc_expired() -> int:
    """Remove entradas expiradas. Retorna quantas foram apagadas."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM bots.context_entries WHERE expires_at IS NOT NULL AND expires_at <= NOW()"
        )
    return int(result.split()[-1])
