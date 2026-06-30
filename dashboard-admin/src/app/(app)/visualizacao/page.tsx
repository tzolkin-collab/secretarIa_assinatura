import { requireAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { Bot, CheckCircle2, Clock3, KeyRound, MessageSquare, Settings2, Smartphone } from 'lucide-react'
import type { Instance } from '@/types'

async function fetchJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await api.get(path)
    if (!res.ok) return fallback
    return (await res.json()) as T
  } catch {
    return fallback
  }
}

type InstanceWithFlags = Instance & {
  is_active?: boolean
}

export default async function VisualizacaoPage() {
  await requireAuth()

  const instances = await fetchJson<InstanceWithFlags[]>('/api/instances', [])

  const activeInstances = instances.filter(i => i.is_active !== false)
  const withAsana = instances.filter(i => !!i.asana_access_token?.trim())
  const withPrompt = instances.filter(i => !!i.system_prompt?.trim())
  const withBriefings = instances.filter(i => i.briefing_morning || i.briefing_afternoon || i.briefing_evening)
  const withPolling = instances.filter(i => !!i.new_tasks_poll_minutes)

  const needsAttention = instances.filter(i => !i.evolution_instance?.trim() || !i.phone_primary?.trim())

  const stats = [
    { label: 'Instâncias', value: instances.length, sub: `${activeInstances.length} ativas`, icon: Bot, color: 'text-sky-500' },
    { label: 'Asana OK', value: withAsana.length, sub: 'token configurado', icon: KeyRound, color: 'text-emerald-500' },
    { label: 'Com briefings', value: withBriefings.length, sub: 'rotinas ativas', icon: Clock3, color: 'text-amber-500' },
    { label: 'Prompt custom', value: withPrompt.length, sub: 'persona ajustada', icon: Settings2, color: 'text-violet-500' },
  ]

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Visualização</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Visão geral operacional das instâncias, conectores e rotinas nativas.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map(s => {
          const Icon = s.icon
          return (
            <div key={s.label} className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{s.label}</span>
                <Icon className={`w-4 h-4 ${s.color}`} />
              </div>
              <p className="text-2xl font-semibold text-zinc-900 dark:text-white mt-2">{s.value}</p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">{s.sub}</p>
            </div>
          )
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Precisa de atenção</h2>
          </div>
          <div className="p-2">
            {needsAttention.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-6 justify-center text-sm text-zinc-400 dark:text-zinc-500">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Todas as instâncias têm WhatsApp e telefone principal configurados.
              </div>
            ) : (
              needsAttention.map(instance => (
                <div key={instance.id} className="px-3 py-2.5 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900 dark:text-white truncate">{instance.name}</span>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">{instance.id}</span>
                  </div>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                    {!instance.evolution_instance?.trim() ? 'Instância Evolution ausente.' : 'Telefone principal ausente.'}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Rotinas nativas</h2>
          </div>
          <div className="p-2">
            <div className="px-3 py-2.5 rounded-lg flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-900 dark:text-white">Briefings diários ativos</span>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{withBriefings.length}</span>
            </div>
            <div className="px-3 py-2.5 rounded-lg flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-900 dark:text-white">Polling de novas tarefas</span>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{withPolling.length}</span>
            </div>
            <div className="px-3 py-2.5 rounded-lg flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-900 dark:text-white">Skills customizadas por prompt</span>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{withPrompt.length}</span>
            </div>
          </div>
        </section>
      </div>

      <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white mb-3">Instâncias</h2>
        {instances.length === 0 ? (
          <p className="text-sm text-zinc-400 dark:text-zinc-500">Nenhuma instância cadastrada ainda.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {instances.map(instance => (
              <div key={instance.id} className="rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-100 dark:border-zinc-700 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">{instance.name}</p>
                    <p className="text-[10px] font-mono text-zinc-400 mt-0.5">{instance.id}</p>
                  </div>
                  <span className={`text-[10px] font-semibold ${instance.is_active === false ? 'text-zinc-400' : 'text-emerald-500'}`}>
                    {instance.is_active === false ? 'INATIVA' : 'ATIVA'}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="text-xs px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                    WhatsApp: {instance.evolution_instance ? 'ok' : 'pendente'}
                  </span>
                  <span className="text-xs px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                    Asana: {instance.asana_access_token ? 'ok' : 'pendente'}
                  </span>
                  <span className="text-xs px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                    Briefings: {instance.briefing_morning || instance.briefing_afternoon || instance.briefing_evening ? 'ativos' : 'off'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
