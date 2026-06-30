import { NextRequest, NextResponse } from 'next/server'
import { botApi } from '@/lib/bot-api'

type Params = { params: Promise<{ id: string; key: string }> }

export async function PUT(req: NextRequest, { params }: Params) {
  const { id, key } = await params
  const body = await req.json()
  const res = await botApi.put(`/api/instances/${id}/context/${encodeURIComponent(key)}`, body)
  const data = await res.json().catch(() => ({}))
  return NextResponse.json(data, { status: res.status })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { id, key } = await params
  const scope = req.nextUrl.searchParams.get('scope') || 'instance'
  const conversation = req.nextUrl.searchParams.get('conversation')
  const url = new URL(`/api/instances/${id}/context/${encodeURIComponent(key)}`, 'http://backend.local')
  url.searchParams.set('scope', scope)
  if (conversation) url.searchParams.set('conversation', conversation)

  const res = await fetch(`${(process.env.BOT_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')}${url.pathname}?${url.searchParams.toString()}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.BOT_API_KEY ? { 'x-api-key': process.env.BOT_API_KEY } : {}),
    },
    signal: AbortSignal.timeout(1500),
  })
  const data = await res.json().catch(() => ({}))
  return NextResponse.json(data, { status: res.status })
}
