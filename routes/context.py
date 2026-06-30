"""
API do context store (B3) — usada pela aba Contexto/debug (F6).

Permite inspecionar e ajustar o estado de uma instância: ver todas as chaves de
um escopo, sobrescrever um valor (override manual) e remover.

Rotas:
  GET    /api/instances/{id}/context?scope=instance[&conversation=...]   lista chaves
  PUT    /api/instances/{id}/context/{key}                               set (override)
  DELETE /api/instances/{id}/context/{key}?scope=...                     remove
"""

from fastapi import APIRouter, Body, Depends, HTTPException

from core import context_store as ctx
from core.security import verify_bot_api_key

router = APIRouter(prefix="/api/instances", tags=["Context"], dependencies=[Depends(verify_bot_api_key)])


@router.get("/{instance_id}/context")
async def get_context(instance_id: str, scope: str = "instance", conversation: str | None = None):
    try:
        return await ctx.ctx_all(instance_id, scope, conversation=conversation)
    except ctx.ContextScopeError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.put("/{instance_id}/context/{key}")
async def set_context(instance_id: str, key: str, data: dict = Body(...)):
    scope = data.get("scope", "instance")
    try:
        await ctx.ctx_set(
            instance_id, scope, key, data.get("value"),
            conversation=data.get("conversation"),
            ttl_seconds=data.get("ttl_seconds"),
        )
    except ctx.ContextScopeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"status": "ok"}


@router.delete("/{instance_id}/context/{key}")
async def delete_context(instance_id: str, key: str, scope: str = "instance", conversation: str | None = None):
    try:
        deleted = await ctx.ctx_delete(instance_id, scope, key, conversation=conversation)
    except ctx.ContextScopeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"status": "deleted" if deleted else "not_found"}
