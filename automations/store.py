"""
Persistência das automações — tabela bots.automations (Rails-owned).

O Python só faz CRUD via asyncpg (mesmo padrão de bots.instances). A criação da
tabela é uma migração Rails (admin-api/db/migrate/..._create_bots_automations.rb).

A receita completa fica em `recipe` (jsonb); colunas como `trigger_type` e
`http_slug` são denormalizadas para roteamento (webhook/cron) e unicidade.
"""

import json

from automations.schema import Automation, OnHttpTrigger, validate_recipe
from integrations.postgres import get_pool


def _http_slug(auto: Automation) -> str | None:
    return auto.trigger.slug if isinstance(auto.trigger, OnHttpTrigger) else None


def _recipe_json(auto: Automation) -> str:
    return json.dumps(auto.model_dump(by_alias=True, mode="json", exclude={"id"}))


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def _row_to_dict(row) -> dict:
    d = dict(row)
    recipe = d.get("recipe")
    if isinstance(recipe, str):
        recipe = json.loads(recipe)
    elif recipe is None:
        recipe = {}
    return {
        "id": str(d["id"]),
        **recipe,
        "instance_id": d["instance_id"],
        "last_run_at": _iso(d.get("last_run_at")),
        "last_run_status": d.get("last_run_status"),
        "last_error": d.get("last_error"),
        "next_run_at": _iso(d.get("next_run_at")),
        "created_at": _iso(d.get("created_at")),
        "updated_at": _iso(d.get("updated_at")),
    }


# ---------------------------------------------------------------------------
# CRUD
# ---------------------------------------------------------------------------

async def create_automation(auto: Automation) -> dict:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            INSERT INTO bots.automations
                (instance_id, name, enabled, author, trigger_type, http_slug, recipe, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW(), NOW())
            RETURNING *
            """,
            auto.instance_id, auto.name, auto.enabled, auto.author,
            auto.trigger.type, _http_slug(auto), _recipe_json(auto),
        )
    return _row_to_dict(row)


async def get_automation(automation_id: int) -> dict | None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT * FROM bots.automations WHERE id = $1", automation_id
        )
    return _row_to_dict(row) if row else None


async def get_automation_model(automation_id: int) -> Automation | None:
    """Reconstrói a Automation tipada (validada) a partir da receita persistida.

    Usado pelo executor (B2): a coluna `recipe` guarda exatamente os campos do
    modelo; só reanexamos o id antes de validar.
    """
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, recipe FROM bots.automations WHERE id = $1", automation_id
        )
    if not row:
        return None
    recipe = row["recipe"]
    if isinstance(recipe, str):
        recipe = json.loads(recipe)
    recipe = {**recipe, "id": str(row["id"])}
    return validate_recipe(recipe)


async def get_automation_by_slug(instance_id: str, slug: str) -> dict | None:
    """Automação on_http ativa com esse slug nesta instância (roteamento de webhook)."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT * FROM bots.automations
            WHERE instance_id = $1 AND http_slug = $2 AND enabled = TRUE
            """,
            instance_id, slug,
        )
    return _row_to_dict(row) if row else None


async def list_by_trigger(trigger_type: str, *, enabled_only: bool = True) -> list[dict]:
    """Automações de um tipo de gatilho (para o dispatcher de cron/mensagem)."""
    pool = await get_pool()
    sql = "SELECT * FROM bots.automations WHERE trigger_type = $1"
    if enabled_only:
        sql += " AND enabled = TRUE"
    async with pool.acquire() as conn:
        rows = await conn.fetch(sql, trigger_type)
    return [_row_to_dict(r) for r in rows]


async def list_automations(instance_id: str | None = None) -> list[dict]:
    """Lista automações. Sem instance_id → visão global cross-instance (F3)."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        if instance_id:
            rows = await conn.fetch(
                "SELECT * FROM bots.automations WHERE instance_id = $1 ORDER BY created_at DESC",
                instance_id,
            )
        else:
            rows = await conn.fetch(
                "SELECT * FROM bots.automations ORDER BY instance_id, created_at DESC"
            )
    return [_row_to_dict(r) for r in rows]


async def update_automation(automation_id: int, auto: Automation) -> dict | None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            UPDATE bots.automations SET
                name = $2, enabled = $3, author = $4,
                trigger_type = $5, http_slug = $6, recipe = $7::jsonb,
                updated_at = NOW()
            WHERE id = $1
            RETURNING *
            """,
            automation_id, auto.name, auto.enabled, auto.author,
            auto.trigger.type, _http_slug(auto), _recipe_json(auto),
        )
    return _row_to_dict(row) if row else None


async def delete_automation(automation_id: int) -> bool:
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM bots.automations WHERE id = $1", automation_id
        )
    return result.split()[-1] != "0"


async def set_run_status(
    automation_id: int,
    status: str,
    *,
    error: str | None = None,
    ran_now: bool = True,
    next_run_at=None,
) -> None:
    """Atualiza observabilidade após um run (chamado pelo executor B2)."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            UPDATE bots.automations SET
                last_run_status = $2,
                last_error = $3,
                last_run_at = CASE WHEN $4 THEN NOW() ELSE last_run_at END,
                next_run_at = COALESCE($5, next_run_at)
            WHERE id = $1
            """,
            automation_id, status, error, ran_now, next_run_at,
        )
