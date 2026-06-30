"""
Schema da receita de automação (B1) — contrato congelado em 22/06.

Uma Automação é uma receita declarativa (tool-use): um gatilho + uma lista
ordenada de passos. Os passos determinísticos (connector_call, condition,
respond, context_*) rodam sem IA; `ai_decision` é o único nó que re-invoca o
modelo e conta no guardrail (ADR-004/005).

A IA emite a receita como argumento de uma tool `create_automation`; o runtime
valida com `validate_recipe()` antes de persistir. Receita inválida é rejeitada
com erro estruturado para a IA corrigir.

Spec completa: Wiki da Tzolkin → D2.
"""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from core.connector_catalog import get_connector, get_operation

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")


# ---------------------------------------------------------------------------
# Gatilhos
# ---------------------------------------------------------------------------

class MessageMatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["keyword", "regex", "always"]
    value: str | None = None

    @model_validator(mode="after")
    def _value_required_unless_always(self) -> "MessageMatch":
        if self.type != "always" and not (self.value and self.value.strip()):
            raise ValueError(f"match.value é obrigatório para type='{self.type}'")
        if self.type == "regex":
            try:
                re.compile(self.value or "")
            except re.error as e:
                raise ValueError(f"regex inválida em match.value: {e}")
        return self


class OnMessageTrigger(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["on_message"]
    match: MessageMatch


class OnScheduleTrigger(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["on_schedule"]
    cron: str
    timezone: str = "America/Sao_Paulo"

    @field_validator("cron")
    @classmethod
    def _valid_cron(cls, v: str) -> str:
        # Valida cedo usando o mesmo parser do runtime (APScheduler).
        from apscheduler.triggers.cron import CronTrigger
        try:
            CronTrigger.from_crontab(v)
        except (ValueError, TypeError) as e:
            raise ValueError(f"expressão cron inválida: {e}")
        return v

    @field_validator("timezone")
    @classmethod
    def _valid_tz(cls, v: str) -> str:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError(f"timezone IANA inválida: {v}")
        return v


class OnHttpTrigger(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["on_http"]
    slug: str
    method: Literal["POST", "GET"] = "POST"

    @field_validator("slug")
    @classmethod
    def _valid_slug(cls, v: str) -> str:
        if not _SLUG_RE.match(v):
            raise ValueError("slug deve ser kebab-case url-safe (a-z, 0-9, '-'), 2–64 chars")
        return v


class OnEventTrigger(BaseModel):
    """Reservado para v2 (depende de webhook-subscription por provedor — ADR-007)."""
    model_config = ConfigDict(extra="forbid")
    type: Literal["on_event"]
    source: str
    event: str


Trigger = Annotated[
    Union[OnMessageTrigger, OnScheduleTrigger, OnHttpTrigger, OnEventTrigger],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# Passos
# ---------------------------------------------------------------------------

_IDENT_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")


class ConnectorCallStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["connector_call"]
    connector: str
    operation: str
    args: dict[str, Any] = Field(default_factory=dict)
    save_as: str | None = None

    @model_validator(mode="after")
    def _exists_in_catalog(self) -> "ConnectorCallStep":
        conn = get_connector(self.connector)
        if conn is None:
            raise ValueError(f"conector desconhecido: '{self.connector}'")
        op = get_operation(self.connector, self.operation)
        if op is None:
            raise ValueError(
                f"operação '{self.operation}' não existe no conector '{self.connector}'"
            )
        missing = op.required_params() - set(self.args.keys())
        if missing:
            raise ValueError(
                f"{self.connector}.{self.operation}: faltam args obrigatórios: {sorted(missing)}"
            )
        if self.save_as and not _IDENT_RE.match(self.save_as):
            raise ValueError("save_as deve ser um identificador válido")
        return self


class AiDecisionStep(BaseModel):
    """Único passo que re-invoca a IA. Conta no guardrail (max_ai_calls_per_run)."""
    model_config = ConfigDict(extra="forbid")
    type: Literal["ai_decision"]
    prompt: str
    input: str | None = None
    output_schema: dict[str, Any]
    save_as: str

    @field_validator("save_as")
    @classmethod
    def _valid_ident(cls, v: str) -> str:
        if not _IDENT_RE.match(v):
            raise ValueError("save_as deve ser um identificador válido")
        return v


class RespondStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["respond"]
    channel: Literal["whatsapp", "http"]
    to: str | None = None
    message: str


class ContextSetStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["context_set"]
    scope: Literal["conversation", "instance"]
    key: str
    value: str


class ContextGetStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["context_get"]
    scope: Literal["conversation", "instance"]
    key: str
    save_as: str

    @field_validator("save_as")
    @classmethod
    def _valid_ident(cls, v: str) -> str:
        if not _IDENT_RE.match(v):
            raise ValueError("save_as deve ser um identificador válido")
        return v


class ConditionStep(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    type: Literal["condition"]
    if_: str = Field(alias="if")
    then: list["Step"] = Field(default_factory=list)
    else_: list["Step"] = Field(default_factory=list, alias="else")


Step = Annotated[
    Union[
        ConnectorCallStep,
        ConditionStep,
        AiDecisionStep,
        RespondStep,
        ContextSetStep,
        ContextGetStep,
    ],
    Field(discriminator="type"),
]

ConditionStep.model_rebuild()


# ---------------------------------------------------------------------------
# Guardrails e Automação
# ---------------------------------------------------------------------------

class Guardrails(BaseModel):
    model_config = ConfigDict(extra="forbid")
    max_ai_calls_per_run: int = Field(default=1, ge=0, le=10)
    max_runs_per_day: int | None = Field(default=None, ge=1)
    max_chain_depth: int = Field(default=3, ge=0, le=10)


class Automation(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    id: str | None = None
    name: str = Field(min_length=1, max_length=120)
    instance_id: str = Field(min_length=1)
    enabled: bool = True
    author: Literal["ai", "operator", "plugin"] = "ai"
    trigger: Trigger
    steps: list[Step] = Field(min_length=1)
    guardrails: Guardrails = Field(default_factory=Guardrails)
    state_scope: Literal["conversation", "instance"] = "instance"

    @model_validator(mode="after")
    def _v1_rules(self) -> "Automation":
        # on_event é reservado para v2.
        if isinstance(self.trigger, OnEventTrigger):
            raise ValueError(
                "gatilho 'on_event' é reservado para v2; use 'on_schedule' (polling) por enquanto"
            )
        # respond via http só faz sentido quando o gatilho é on_http.
        if not isinstance(self.trigger, OnHttpTrigger):
            for step in _walk(self.steps):
                if isinstance(step, RespondStep) and step.channel == "http":
                    raise ValueError("respond channel='http' exige gatilho 'on_http'")
        # O orçamento declarado precisa cobrir o pior caminho de chamadas de IA.
        worst = self.max_ai_calls_on_any_path()
        if worst > self.guardrails.max_ai_calls_per_run:
            raise ValueError(
                f"a receita pode chamar a IA até {worst}x num run, mas "
                f"max_ai_calls_per_run={self.guardrails.max_ai_calls_per_run}. "
                f"Aumente o orçamento ou reduza os passos ai_decision."
            )
        return self

    def max_ai_calls_on_any_path(self) -> int:
        """Pior caso de chamadas de IA num único run (ramos if/else são exclusivos)."""
        return _max_ai_calls(self.steps)


# ---------------------------------------------------------------------------
# Travessia auxiliar
# ---------------------------------------------------------------------------

def _walk(steps: list) -> list:
    """Achata todos os passos, descendo em condition.then/else."""
    flat: list = []
    for step in steps:
        flat.append(step)
        if isinstance(step, ConditionStep):
            flat.extend(_walk(step.then))
            flat.extend(_walk(step.else_))
    return flat


def _max_ai_calls(steps: list) -> int:
    total = 0
    for step in steps:
        if isinstance(step, AiDecisionStep):
            total += 1
        elif isinstance(step, ConditionStep):
            total += max(_max_ai_calls(step.then), _max_ai_calls(step.else_))
    return total


# ---------------------------------------------------------------------------
# Entrada pública
# ---------------------------------------------------------------------------

class RecipeValidationError(ValueError):
    """Erro de validação de receita, com mensagens prontas para devolver à IA/UI."""

    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("; ".join(errors))


def validate_recipe(data: dict) -> Automation:
    """Valida um dict de receita e devolve a Automation tipada.

    Levanta RecipeValidationError com a lista de problemas em linguagem clara —
    é isso que a API (B7) devolve quando a IA emite uma receita inválida.
    """
    try:
        return Automation.model_validate(data)
    except ValidationError as e:
        errors = [_fmt_error(err) for err in e.errors()]
        raise RecipeValidationError(errors) from e


def _fmt_error(err: dict) -> str:
    loc = ".".join(str(p) for p in err.get("loc", ()) if p != "function-after")
    msg = err.get("msg", "inválido")
    return f"{loc}: {msg}" if loc else msg
