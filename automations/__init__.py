"""
Pacote de Automações (receitas tool-use).

Implementa o modelo decidido nos ADRs 003/004/005:
uma Automação é uma *receita declarativa* que a IA emite como tool call
(não código livre), validada contra schema e executada pelo runtime.

Módulos:
  - catalog : registro de conectores e suas operações (o que a IA pode compor)
  - schema  : modelos Pydantic da receita + validação (B1)

Specs: Wiki da Tzolkin D1 (arquitetura) e D2 (este schema).
"""

from automations.schema import (
    Automation,
    Trigger,
    Step,
    Guardrails,
    validate_recipe,
    RecipeValidationError,
)

__all__ = [
    "Automation",
    "Trigger",
    "Step",
    "Guardrails",
    "validate_recipe",
    "RecipeValidationError",
]
