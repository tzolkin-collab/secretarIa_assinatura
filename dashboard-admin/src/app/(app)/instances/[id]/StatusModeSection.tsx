'use client'

import { useEffect, useState, useTransition } from 'react'
import { CircleCheck, Coffee, CalendarClock } from 'lucide-react'
import { useToast } from '@/contexts/ToastContext'
import {
  getOperationalStatus,
  setOperationalStatus,
  type OperationalStatus,
} from './status-actions'

const MODES: Array<{
  id: OperationalStatus
  label: string
  help: string
  icon: React.ElementType
  active: string
}> = [
  { id: 'available', label: 'Disponível', help: 'Responde normalmente.',            icon: CircleCheck,   active: 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400' },
  { id: 'meeting',   label: 'Reunião',    help: 'Auto-reply de reunião a quem escrever.', icon: Coffee,    active: 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400' },
  { id: 'event',     label: 'Evento',     help: 'Auto-reply de evento a quem escrever.',  icon: CalendarClock, active: 'border-rose-400 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400' },
]

export function StatusModeSection({ instanceId }: { instanceId: string }) {
  const { toast } = useToast()
  const [current, setCurrent] = useState<OperationalStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [duration, setDuration] = useState<string>('')
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    getOperationalStatus(instanceId).then(s => {
      setCurrent(s)
      setLoading(false)
    })
  }, [instanceId])

  const apply = (mode: OperationalStatus) => {
    const previous = current
    setCurrent(mode) // otimista
    startTransition(async () => {
      const mins = mode === 'available' ? null : (duration ? Number(duration) : null)
      const res = await setOperationalStatus(instanceId, mode, mins)
      if ('error' in res) {
        setCurrent(previous)
        toast(res.error, 'error')
      } else {
        const label = MODES.find(m => m.id === mode)?.label ?? mode
        toast(`Modo "${label}" ativado.`, 'success')
      }
    })
  }

  if (loading) {
    return <div className="h-24 bg-zinc-100 dark:bg-zinc-800 rounded-xl animate-pulse" />
  }

  if (current === null) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 px-4 py-6 text-center bg-white dark:bg-zinc-900">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Backend offline — não foi possível ler o modo atual. Tente novamente com o bot ligado.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-3">
        {MODES.map(({ id, label, help, icon: Icon, active }) => {
          const isActive = current === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => apply(id)}
              disabled={pending}
              className={`flex flex-col items-center gap-1.5 px-3 py-4 rounded-xl border text-center transition-colors disabled:opacity-60 ${
                isActive
                  ? active
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">{help}</span>
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={1440}
          value={duration}
          onChange={e => setDuration(e.target.value)}
          placeholder="duração (min)"
          className="w-36 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-400"
        />
        <span className="text-xs text-zinc-400 dark:text-zinc-500">
          Opcional — aplica ao ligar Reunião/Evento. Vazio = sem expiração automática.
        </span>
      </div>
    </div>
  )
}
