import { NextRequest, NextResponse } from 'next/server'
import { botApi } from '@/lib/bot-api'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params
  const scope = req.nextUrl.searchParams.get('scope') || 'instance'
  const conversation = req.nextUrl.searchParams.get('conversation')
  const res = await botApi.get(`/api/instances/${id}/context`, conversation ? { scope, conversation } : { scope })
  const data = await res.json().catch(() => ({}))
  return NextResponse.json(data, { status: res.status })
}
