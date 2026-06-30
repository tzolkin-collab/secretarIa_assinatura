"""
Shim de compatibilidade temporária.

O catálogo real foi movido para `core.connector_catalog` para desacoplar
conectores do pacote `automations/` durante a limpeza do legado.
"""

from core.connector_catalog import (
    CONNECTOR_CATALOG,
    ConfigField,
    Connector,
    Operation,
    OperationParam,
    get_connector,
    get_operation,
    has_operation,
    known_connectors,
)
