"""
Catálogo neutro de conectores e operações compartilhado pelo sistema.

Este módulo concentra as definições de conectores fora de `automations/` para
permitir a remoção gradual do legado sem quebrar as rotas de conectores e as
partes do runtime que ainda validam receitas.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class OperationParam:
    name: str
    required: bool = False
    type: str = "string"  # string | number | boolean | object | list
    description: str = ""


@dataclass(frozen=True)
class Operation:
    name: str
    kind: str  # "read" | "write"
    summary: str
    params: tuple[OperationParam, ...] = ()
    returns: str = ""

    def required_params(self) -> frozenset[str]:
        return frozenset(p.name for p in self.params if p.required)


@dataclass(frozen=True)
class ConfigField:
    """Credencial/parâmetro de configuração de um conector (renderizado como form no F5)."""

    key: str
    label: str
    type: str = "string"  # string | secret
    required: bool = True


@dataclass(frozen=True)
class Connector:
    name: str
    label: str
    operations: dict[str, Operation] = field(default_factory=dict)
    # Config via UI (B6): onde as credenciais moram e quais campos o form expõe.
    #   instance_columns -> colunas de bots.instances (ex: Asana)
    #   external_oauth   -> gerenciado por broker OAuth, não configurável por form (ex: Drive)
    #   connector_tokens -> bots.connector_tokens (jsonb)
    storage: str = "connector_tokens"
    config_fields: tuple[ConfigField, ...] = ()


def _op(
    name: str,
    kind: str,
    summary: str,
    params: tuple[OperationParam, ...] = (),
    returns: str = "",
) -> tuple[str, Operation]:
    return name, Operation(name=name, kind=kind, summary=summary, params=params, returns=returns)


# ---------------------------------------------------------------------------
# Asana — espelha integrations/asana_client.py
# ---------------------------------------------------------------------------

_ASANA = Connector(
    name="asana",
    label="Asana",
    storage="instance_columns",
    config_fields=(
        ConfigField("asana_access_token", "Access Token", "secret", required=True),
        ConfigField("asana_workspace_gid", "Workspace GID", "string", required=True),
        ConfigField("asana_project_gid", "Project GID (padrão)", "string", required=False),
        ConfigField("asana_section_gid", "Section GID (atas)", "string", required=False),
        ConfigField("asana_user_gid", "User GID", "string", required=False),
    ),
    operations=dict(
        [
            _op(
                "get_my_tasks",
                "read",
                "Tarefas atribuídas ao dono do token (assignee=me).",
                (
                    OperationParam(
                        "days_ahead",
                        False,
                        "number",
                        "0=hoje, N=próximos N dias, vazio=todas incompletas",
                    ),
                    OperationParam("overdue_only", False, "boolean", "Apenas vencidas"),
                ),
                "lista de tarefas",
            ),
            _op(
                "get_overdue_tasks",
                "read",
                "Tarefas incompletas com prazo no passado.",
                (OperationParam("project_gid", False, "string"),),
                "lista de tarefas",
            ),
            _op(
                "get_tasks_due_soon",
                "read",
                "Tarefas vencendo nos próximos N dias.",
                (
                    OperationParam("days_ahead", False, "number"),
                    OperationParam("project_gid", False, "string"),
                ),
                "lista de tarefas",
            ),
            _op(
                "get_project_tasks",
                "read",
                "Tarefas incompletas de um projeto.",
                (OperationParam("project_gid", False, "string"),),
                "lista de tarefas",
            ),
            _op(
                "search_task_by_name",
                "read",
                "Busca tarefas por nome (typeahead).",
                (OperationParam("query", True, "string"),),
                "lista de tarefas",
            ),
            _op(
                "get_task",
                "read",
                "Detalhes de uma tarefa pelo GID.",
                (OperationParam("task_gid", True, "string"),),
                "tarefa",
            ),
            _op(
                "create_task",
                "write",
                "Cria uma tarefa.",
                (
                    OperationParam("name", True, "string"),
                    OperationParam("project_gid", False, "string"),
                    OperationParam("due_on", False, "string", "YYYY-MM-DD"),
                    OperationParam("notes", False, "string"),
                ),
                "tarefa criada",
            ),
            _op(
                "update_task",
                "write",
                "Atualiza campos de uma tarefa.",
                (
                    OperationParam("task_gid", True, "string"),
                    OperationParam(
                        "fields",
                        True,
                        "object",
                        "name, due_on, notes, completed, assignee",
                    ),
                ),
                "tarefa atualizada",
            ),
            _op(
                "complete_task",
                "write",
                "Marca tarefa como concluída.",
                (OperationParam("task_gid", True, "string"),),
                "tarefa",
            ),
            _op(
                "delete_task",
                "write",
                "Move tarefa para a lixeira.",
                (OperationParam("task_gid", True, "string"),),
                "bool",
            ),
            _op(
                "add_comment_to_task",
                "write",
                "Adiciona comentário a uma tarefa.",
                (
                    OperationParam("task_gid", True, "string"),
                    OperationParam("text", True, "string"),
                ),
                "comentário",
            ),
        ]
    ),
)


# ---------------------------------------------------------------------------
# Google Drive — espelha integrations/google_drive.py
# ---------------------------------------------------------------------------

_GOOGLE_DRIVE = Connector(
    name="google_drive",
    label="Google Drive",
    storage="external_oauth",  # token gerenciado pelo broker Rails — não configurável por form
    operations=dict(
        [
            _op(
                "upload_file",
                "write",
                "Faz upload de um arquivo para a subpasta correta.",
                (
                    OperationParam("filename", True, "string"),
                    OperationParam("mime_type", True, "string"),
                    OperationParam(
                        "subfolder",
                        False,
                        "string",
                        "Imagens, Áudios, Documentos, Atas...",
                    ),
                    OperationParam(
                        "source",
                        True,
                        "string",
                        "Referência ao binário (passo anterior/contexto)",
                    ),
                ),
                "{id, name, webViewLink}",
            ),
        ]
    ),
)


CONNECTOR_CATALOG: dict[str, Connector] = {
    _ASANA.name: _ASANA,
    _GOOGLE_DRIVE.name: _GOOGLE_DRIVE,
}


def get_connector(name: str) -> Connector | None:
    return CONNECTOR_CATALOG.get(name)


def get_operation(connector: str, operation: str) -> Operation | None:
    conn = CONNECTOR_CATALOG.get(connector)
    return conn.operations.get(operation) if conn else None


def has_operation(connector: str, operation: str) -> bool:
    return get_operation(connector, operation) is not None


def known_connectors() -> frozenset[str]:
    return frozenset(CONNECTOR_CATALOG.keys())
