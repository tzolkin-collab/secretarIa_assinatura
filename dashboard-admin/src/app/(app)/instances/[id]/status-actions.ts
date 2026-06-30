'use server'

// Controle do modo de atendimento da instância (available / meeting / event).
// Fala direto com o backend FastAPI (routes/system.py), fora do prefixo /api.

const botUrl = (process.env.BOT_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

export type OperationalStatus = 'available' | 'meeting' | 'event'

function botHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...(process.env.BOT_API_KEY ? { 'x-api-key': process.env.BOT_API_KEY } : {}),
  }
}

export async function getOperationalStatus(instanceId: string): Promise<OperationalStatus | null> {
  try {
    const res = await fetch(`${botUrl}/system/${instanceId}/status`, {
      headers: botHeaders(),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = await res.json()
    const s = data?.status
    return s === 'meeting' || s === 'event' ? s : 'available'
  } catch {
    return null
  }
}

export async function setOperationalStatus(
  instanceId: string,
  status: OperationalStatus,
  durationMinutes?: number | null,
): Promise<{ success: true } | { error: string }> {
  try {
    const body = status === 'available' ? {} : { duration_minutes: durationMinutes ?? null }
    const res = await fetch(`${botUrl}/system/${instanceId}/status/${status}`, {
      method: 'POST',
      headers: botHeaders(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      return { error: txt || 'Falha ao atualizar o modo de atendimento.' }
    }
    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Erro de rede.' }
  }
}
