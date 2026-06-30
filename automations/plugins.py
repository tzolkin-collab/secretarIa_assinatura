"""
Registro de Plugins (B8 — ADR-010, camada de distribuição).

Um Plugin é um bundle interno: declara automações (templates de receita),
conectores requeridos e skills a habilitar. Instalar numa instância provisiona
tudo de uma vez; desinstalar remove o que foi criado.

Plugins são definidos em código (catálogo fechado, instalado via UI). Cada
template de automação é uma receita válida (B1) sem `instance_id` — preenchido na
instalação.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Plugin:
    name: str
    label: str
    description: str
    required_connectors: tuple[str, ...] = ()
    skills: tuple[str, ...] = ()
    automations: tuple[dict, ...] = field(default_factory=tuple)


# ---------------------------------------------------------------------------
# Templates de automação (receitas sem instance_id)
# ---------------------------------------------------------------------------

_BRIEFING_MATINAL = {
    "name": "Briefing matinal (Asana)",
    "enabled": True,
    "author": "plugin",
    "trigger": {"type": "on_schedule", "cron": "0 10 * * 1-5", "timezone": "America/Sao_Paulo"},
    "guardrails": {"max_ai_calls_per_run": 1, "max_runs_per_day": 3},
    "steps": [
        {"type": "connector_call", "connector": "asana", "operation": "get_my_tasks",
         "args": {"overdue_only": False}, "save_as": "tasks"},
        {"type": "condition", "if": "{{tasks.length}} > 0",
         "then": [
             {"type": "ai_decision", "prompt": "Resuma estas tarefas em 1 frase amigável",
              "input": "{{tasks}}", "output_schema": {"summary": "string"}, "save_as": "resumo"},
             {"type": "respond", "channel": "whatsapp", "to": "{{instance.owner}}",
              "message": "Bom dia! {{resumo.summary}}"},
         ],
         "else": [
             {"type": "respond", "channel": "whatsapp", "to": "{{instance.owner}}",
              "message": "Bom dia! Sem pendências para hoje."},
         ]},
        {"type": "context_set", "scope": "instance", "key": "ultimo_briefing_plugin", "value": "{{now}}"},
    ],
}


# ---------------------------------------------------------------------------
# Catálogo de plugins
# ---------------------------------------------------------------------------

_SECRETARIA_ASANA = Plugin(
    name="secretaria_asana",
    label="Secretária Asana",
    description="Briefings diários de tarefas do Asana por WhatsApp. Requer o conector Asana configurado.",
    required_connectors=("asana",),
    skills=("asana_query", "asana_task"),
    automations=(_BRIEFING_MATINAL,),
)


PLUGIN_REGISTRY: dict[str, Plugin] = {
    _SECRETARIA_ASANA.name: _SECRETARIA_ASANA,
}


def get_plugin(name: str) -> Plugin | None:
    return PLUGIN_REGISTRY.get(name)
