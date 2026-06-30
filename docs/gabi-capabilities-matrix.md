# Gabi Capabilities Matrix

Fonte de verdade funcional: `Bot_Gabi/Assinatura`.

Objetivo desta matriz: traduzir o produto real da Gabi para a stack
`secretarIa_assinatura-main`, tratando cada feature como uma capability por
instancia, com dependencias explicitas em conectores, skills e rotinas.

## Legenda
- `ready`: capability ja existe de forma usavel na stack nova
- `partial`: existe parcialmente ou com UX/readiness incompletos
- `pending`: ainda nao portada para a stack nova
- `planned`: existe ideia/base, mas ainda nao virou capability first-class

## Capabilities reais da Gabi

| Capability | Estado novo | Dependencias | Fonte no Bot_Gabi | Observacao |
| --- | --- | --- | --- | --- |
| Conversa geral | ready | Gemini, WhatsApp | `bot/llm/gemini_chat.py` | Ja existe como skill `chat` sempre ativa |
| Midia (audio/imagem) | ready | Gemini, WhatsApp | `bot/handlers/media.py` | Ja existe como skill `media` sempre ativa |
| Criar tarefas Asana | ready | Asana, skill `asana_task` | `bot/handlers/asana_task.py` | Ja existe na stack nova |
| Consultar/atualizar/concluir/buscar tarefas | ready | Asana, skills built-in | `bot/llm/gemini_chat.py` | Ja existe via skills built-in |
| Link da ultima tarefa | ready | Asana, skill `link_request` | `routes/webhook.py` | Ja existe na stack nova |
| Ata de reuniao | partial | Asana, skill `ata` | `bot/handlers/meeting_minutes.py` | Fluxo base existe, mas ainda sem capability dedicada no painel |
| Briefings Asana | ready | Asana, horarios por instancia | `system/cron_jobs.py` | Ja existe em `Rotinas` |
| Polling de novas tarefas | ready | Asana, polling por instancia | `system/cron_jobs.py` | Ja existe em `Rotinas` |
| Auto-reply ocupada (meeting/event) | partial | WhatsApp, estado operacional | `routes/webhook.py`, `system/handlers/meeting_notify.py` | Falta virar capability/toggle first-class no painel |
| Digest de e-mail | pending | Gmail, scheduler, Gemini | `bot/handlers/email_digest.py` | Ainda nao portada |
| Upload de ata no Drive | pending | Google Drive, ata | `bot/handlers/meeting_minutes.py`, `integrations/google_drive.py` | Ainda nao portado por instancia |
| Upload generico de midia para Drive | planned | Google Drive, midia | `bot/handlers/drive_upload.py` | No Bot_Gabi existe, mas estava desconectado do webhook |
| Comandos operacionais /meet /evento /fimmeet | partial | WhatsApp, estado operacional | `routes/webhook.py` | Precisam virar UX de painel e nao depender de comando textual |

## Traducao para a stack nova

### 1. Conectores
- Asana: por instancia, com status de readiness
- Google Drive: precisa sair do modelo global e virar por instancia
- Gmail: precisa entrar como conector first-class
- Evolution/WhatsApp: ja existe por instancia

### 2. Skills
- Continuam cobrindo capacidades atomicas do agente
- Ex.: `asana_task`, `asana_query`, `ata`, `media`
- Nao devem carregar sozinhas sem readiness de conector

### 3. Capabilities
- Camada de produto que o usuario enxerga e liga/desliga
- Ex.: `Asana Operacional`, `Ata + Drive`, `Digest de E-mail`, `Auto-reply Ocupada`
- Cada capability depende de skills, conectores e settings

### 4. Presets
- `Gabi`: conjunto recomendado para operacao comercial/assistente
- `Marcelle`: conjunto recomendado para operacao tecnica
- Preset nao substitui readiness; so aplica configuracao inicial

## Proximos passos tecnicos

### P1
- Modelar capabilities first-class no painel por instancia
- Portar Gmail digest
- Portar upload de ata no Drive por instancia
- Portar estado operacional `meeting/event/available` para UX do painel

### P2
- Tirar Google Drive do modo global e isolar por instancia
- Validar dependencias de readiness entre skill e conector
- Esconder ou refatorar plugins ate virarem bundles reais de capabilities

### P3
- Introduzir RBAC por instancia
- Separar papeis: admin global, operador, editor, cliente, auditor
