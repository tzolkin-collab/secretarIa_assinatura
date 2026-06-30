"""
Instalação/desinstalação de plugins (B8) — tabela bots.instance_plugins.

Instalar provisiona as automações do plugin (cada template vira uma automação na
instância) e registra os ids criados. Desinstalar remove exatamente essas
automações e o registro. Idempotência: já instalado → erro claro.

Skills declaradas pelo plugin são reportadas como requisito; o toggle por
instância segue no sistema de skills (não alteramos aqui no v1).
"""

import json

from automations import store
from automations.plugins import PLUGIN_REGISTRY, get_plugin
from automations.schema import validate_recipe
from core.logger import system_logger
from integrations.postgres import get_pool


class PluginError(RuntimeError):
    pass


async def list_installed(instance_id: str) -> dict[str, dict]:
    """Mapa plugin_name -> {installed_automation_ids} do que está instalado na instância."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT plugin_name, installed_automation_ids FROM bots.instance_plugins WHERE instance_id = $1",
            instance_id,
        )
    out: dict[str, dict] = {}
    for r in rows:
        ids = r["installed_automation_ids"]
        if isinstance(ids, str):
            ids = json.loads(ids)
        out[r["plugin_name"]] = {"installed_automation_ids": ids or []}
    return out


async def install_plugin(instance_id: str, plugin_name: str) -> dict:
    plugin = get_plugin(plugin_name)
    if not plugin:
        raise PluginError(f"plugin desconhecido: '{plugin_name}'")

    installed = await list_installed(instance_id)
    if plugin_name in installed:
        raise PluginError(f"plugin '{plugin_name}' já está instalado nesta instância")

    # Provisiona as automações do plugin.
    created_ids: list[int] = []
    for tmpl in plugin.automations:
        auto = validate_recipe({**tmpl, "instance_id": instance_id, "author": "plugin"})
        created = await store.create_automation(auto)
        created_ids.append(int(created["id"]))

    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO bots.instance_plugins
                (instance_id, plugin_name, installed_automation_ids, created_at, updated_at)
            VALUES ($1, $2, $3::jsonb, NOW(), NOW())
            """,
            instance_id, plugin_name, json.dumps(created_ids),
        )
    system_logger.info(
        f"[PLUGIN] Instalado '{plugin_name}' em {instance_id} | automações: {created_ids}"
    )
    return {
        "plugin": plugin_name,
        "installed_automation_ids": created_ids,
        "required_connectors": list(plugin.required_connectors),
        "skills": list(plugin.skills),
    }


async def uninstall_plugin(instance_id: str, plugin_name: str) -> bool:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT installed_automation_ids FROM bots.instance_plugins WHERE instance_id = $1 AND plugin_name = $2",
            instance_id, plugin_name,
        )
    if not row:
        return False

    ids = row["installed_automation_ids"]
    if isinstance(ids, str):
        ids = json.loads(ids)
    for aid in ids or []:
        await store.delete_automation(int(aid))

    async with pool.acquire() as conn:
        await conn.execute(
            "DELETE FROM bots.instance_plugins WHERE instance_id = $1 AND plugin_name = $2",
            instance_id, plugin_name,
        )
    system_logger.info(f"[PLUGIN] Desinstalado '{plugin_name}' de {instance_id} | removidas: {ids}")
    return True
