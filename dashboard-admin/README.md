# Dashboard Admin

Painel administrativo da SecretarIA, pensado para deploy separado na Vercel.

## Deploy recomendado
- Hospedagem: Vercel
- Domínio: `https://admin.seudominio.com`

## Dependências externas
- `RAILS_API_URL=https://api-admin.seudominio.com`
- `BOT_BACKEND_URL=https://bot.seudominio.com`
- `BOT_API_KEY=...` (mesma chave configurada no bot FastAPI)

## Login
- Fluxo padrão: e-mail/senha contra o Rails
- O cookie de sessão fica no próprio domínio do frontend (`admin_session`)
- O frontend não depende de cookie compartilhado com o backend

## Google Login
- Opcional
- Configure:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_LOGIN_REDIRECT_URI=https://admin.seudominio.com/api/auth/google/callback`
  - `NEXT_PUBLIC_APP_URL=https://admin.seudominio.com`

## Desenvolvimento local
```bash
npm install
npm run dev
```

## Observações
- O dashboard não usa mais rewrite global de `/api/*` para o bot.
- Chamadas ao bot são feitas por URL pública e protegidas por `x-api-key` quando `BOT_API_KEY` está configurada.
