"""
API de Plugins (B8) — consumida pela tela de Plugins (F7).

Catálogo de plugins internos por instância.

Durante a remoção do legado de automações, instalação/desinstalação ficam
temporariamente bloqueadas para evitar provisionar receitas que não serão
executadas pelo runtime atual.

Rotas:
  GET    /api/plugins                               catálogo
  GET    /api/instances/{id}/plugins                instalados + status
  POST   /api/instances/{id}/plugins/{plugin}       instala
  DELETE /api/instances/{id}/plugins/{plugin}       desinstala
"""

from fastapi import APIRouter, Depends, HTTPException

from automations import plugins_store
from automations.plugins import PLUGIN_REGISTRY
from core.security import verify_bot_api_key
from integrations.postgres import get_instance

router = APIRouter(prefix="/api", tags=["Plugins"], dependencies=[Depends(verify_bot_api_key)])


def _catalog_entry(p) -> dict:
    return {
        "label": p.label,
        "description": p.description,
        "required_connectors": list(p.required_connectors),
        "skills": list(p.skills),
    }


@router.get("/plugins")
async def list_plugins():
    return {name: _catalog_entry(p) for name, p in PLUGIN_REGISTRY.items()}


@router.get("/instances/{instance_id}/plugins")
async def instance_plugins(instance_id: str):
    if not await get_instance(instance_id):
        raise HTTPException(status_code=404, detail="Instância não encontrada")
    installed = await plugins_store.list_installed(instance_id)
    return {
        name: {
            **_catalog_entry(p),
            "installed": name in installed,
        }
        for name, p in PLUGIN_REGISTRY.items()
    }


@router.post("/instances/{instance_id}/plugins/{plugin_name}", status_code=201)
async def install(instance_id: str, plugin_name: str):
    if not await get_instance(instance_id):
        raise HTTPException(status_code=404, detail="Instância não encontrada")
    raise HTTPException(
        status_code=410,
        detail="Instalação de plugins está temporariamente desabilitada durante a remoção do legado de automações.",
    )


@router.delete("/instances/{instance_id}/plugins/{plugin_name}")
async def uninstall(instance_id: str, plugin_name: str):
    raise HTTPException(
        status_code=410,
        detail="Desinstalação de plugins está temporariamente desabilitada durante a remoção do legado de automações.",
    )
