"""
Shim de compatibilidade temporária.

O context store real foi movido para `core.context_store` para desacoplar
estado persistente do pacote `automations/`.
"""

from core.context_store import (
    ContextScopeError,
    ctx_all,
    ctx_delete,
    ctx_get,
    ctx_set,
    ctx_update,
    gc_expired,
)
