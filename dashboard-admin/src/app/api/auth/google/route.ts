import { NextRequest, NextResponse } from 'next/server'

function resolveRedirectUri(req: NextRequest) {
  return process.env.GOOGLE_LOGIN_REDIRECT_URI || `${req.nextUrl.origin}/api/auth/google/callback`
}

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const redirectUri = resolveRedirectUri(req)

  if (!clientId || !redirectUri) {
    return NextResponse.json(
      { error: 'GOOGLE_CLIENT_ID ou GOOGLE_LOGIN_REDIRECT_URI não configurados' },
      { status: 500 },
    )
  }

  const state = crypto.randomUUID()

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
    state,
  })

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
  )

  res.cookies.set('oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 10, // 10 min
    path: '/',
  })

  return res
}
