"""
Barramento de trace — dá visibilidade ao vivo do que o bot faz (cockpit de teste).

Um emissor por conexão/contexto via ContextVar (mesmo padrão de current_instance).
Pontos quentes (chamadas de LLM, function calling e traces do agente) chamam
`emit(...)`; se houver um emissor ativo, o evento vai pro WebSocket do cockpit.
Fora de teste, é no-op.
"""

from contextvars import ContextVar
from typing import Any, Awaitable, Callable, Optional

Emitter = Callable[[dict], Awaitable[None]]

_emitter: ContextVar[Optional[Emitter]] = ContextVar("trace_emitter", default=None)


def set_emitter(fn: Emitter) -> None:
    _emitter.set(fn)


def clear_emitter() -> None:
    _emitter.set(None)


def active() -> bool:
    return _emitter.get() is not None


async def emit(type: str, **data: Any) -> None:
    """Emite um evento de trace. No-op se não houver emissor ativo."""
    fn = _emitter.get()
    if fn is None:
        return
    try:
        await fn({"type": type, **data})
    except Exception:
        # trace nunca deve quebrar o fluxo real do bot
        pass
