# SecretarIA Assinatura

Aplicação principal da SecretarIA Assinatura.

## Arquitetura recomendada
- `admin-api` no EasyPanel
- `secretarIa_assinatura-main` (bot FastAPI) no EasyPanel
- `dashboard-admin` na Vercel

## Responsabilidades
- `main.py`: bot FastAPI, webhook da Evolution, rotinas e integrações
- `dashboard-admin/`: painel administrativo Next.js para deploy separado
- `core/`: contexto, segurança e utilitários compartilhados
- `routes/`: APIs operacionais do bot

## URLs esperadas em produção
- `https://api-admin.seudominio.com` → Rails `admin-api`
- `https://bot.seudominio.com` → FastAPI do bot
- `https://admin.seudominio.com` → dashboard Next.js na Vercel

## Webhook da Evolution
- URL correta: `https://bot.seudominio.com/webhook/evolution`
- O valor de `payload.instance` precisa bater com `bots.instances.evolution_instance`

## Segurança mínima
- Configure `BOT_API_KEY` no bot
- Configure a mesma `BOT_API_KEY` na Vercel
- As rotas administrativas do bot aceitam `x-api-key`; webhook e health continuam públicos

## Variáveis importantes do bot
- `BOT_PUBLIC_URL`: domínio público do bot usado para registrar webhook
- `BOT_API_KEY`: chave compartilhada com o dashboard hospedado na Vercel
- `RAILS_API_URL`: URL pública do `admin-api`
- `RAILS_BOT_SERVICE_KEY`: chave do broker interno de tokens
- `GOOGLE_OAUTH_REDIRECT_URI`: callback do OAuth do bot (`/auth/drive/callback`)

## Como rodar localmente
### Bot Python
```bash
docker compose up -d
```

### Bot Python sem Docker
```bash
pip install -r requirements.txt
python main.py
```

### Dashboard Admin
```bash
cd dashboard-admin
npm install
npm run dev
```

## Notas
- O bot não serve mais o frontend estático; o painel deve ser publicado separadamente.
- O OAuth do Google do bot pede escopos de `Drive + Gmail`, para cobrir upload e digest de e-mail.
- O token Google pode ser global ou por instância; o runtime usa fallback automático para o token global.
