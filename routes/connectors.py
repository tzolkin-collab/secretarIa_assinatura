"""
API de Conectores config-via-UI (B6) — consumida pela tela de Conectores (F5).

Lê o registro de conectores (catalog) para saber quais campos cada um expõe e
onde as credenciais moram, e oferece status/edição por instância. O cliente do
conector segue em código (ADR-007); só a credencial entra via form.

Rotas:
  GET  /api/connectors                              catálogo de config (form schema)
  GET  /api/instances/{id}/connectors               status por instância
  PUT  /api/instances/{id}/connectors/{connector}   salva credenciais
"""

from fastapi import APIRouter, Body, Depends, HTTPException

from core.connector_catalog import CONNECTOR_CATALOG
from core.logger import system_logger
from core.security import verify_bot_api_key
from integrations.postgres import (
    get_connector_token,
    get_instance,
    save_connector_token,
    update_instance_fields,
)

router = APIRouter(prefix="/api", tags=["Connectors"], dependencies=[Depends(verify_bot_api_key)])


@router.get("/connectors")
async def list_connectors():
    """Schema de configuração de cada conector — para o form do F5. Sem valores."""
    return {
        name: {
            "label": c.label,
            "storage": c.storage,
            "fields": [
                {"key": f.key, "label": f.label, "type": f.type, "required": f.required}
                for f in c.config_fields
            ],
        }
        for name, c in CONNECTOR_CATALOG.items()
    }


@router.get("/instances/{instance_id}/connectors")
async def instance_connectors(instance_id: str):
    """Status de configuração de cada conector nesta instância (sem expor segredos)."""
    inst = await get_instance(instance_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Instância não encontrada")

    out: dict = {}
    for name, c in CONNECTOR_CATALOG.items():
        if c.storage == "instance_columns":
            set_fields = [f.key for f in c.config_fields if str(inst.get(f.key) or "").strip()]
            required = [f.key for f in c.config_fields if f.required]
            configured = all(str(inst.get(k) or "").strip() for k in required) if required else bool(set_fields)
            out[name] = {"configured": configured, "fields_set": set_fields}
        elif c.storage == "external_oauth":
            out[name] = {"configured": None, "managed": "oauth"}
        else:  # connector_tokens
            tok = await get_connector_token(name, instance_id)
            out[name] = {"configured": tok is not None, "fields_set": ["token"] if tok else []}
    return out


@router.put("/instances/{instance_id}/connectors/{connector}")
async def set_connector(instance_id: str, connector: str, data: dict = Body(...)):
    c = CONNECTOR_CATALOG.get(connector)
    if not c:
        raise HTTPException(status_code=404, detail="Conector desconhecido")
    if not await get_instance(instance_id):
        raise HTTPException(status_code=404, detail="Instância não encontrada")

    values = data.get("values", data)
    if not isinstance(values, dict):
        raise HTTPException(status_code=422, detail="Esperado um objeto de valores")

    if c.storage == "external_oauth":
        raise HTTPException(
            status_code=400,
            detail=f"{c.label} é gerenciado via OAuth (broker), não configurável por form.",
        )

    if c.storage == "instance_columns":
        allowed = {f.key for f in c.config_fields}
        fields = {k: v for k, v in values.items() if k in allowed}  # whitelist — segurança do UPDATE
        if not fields:
            raise HTTPException(status_code=422, detail="Nenhum campo de configuração válido enviado")
        await update_instance_fields(instance_id, fields)
    else:  # connector_tokens
        await save_connector_token(connector, values, instance_id=instance_id)

    system_logger.info(f"[CONNECTOR] {connector} configurado | instance: {instance_id}")
    return {"status": "ok"}
