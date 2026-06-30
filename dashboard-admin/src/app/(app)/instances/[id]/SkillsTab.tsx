'use client'

import { useEffect, useState, useTransition } from 'react'
import { useToast } from '@/contexts/ToastContext'
import { Toggle } from '@/components/ui/Toggle'
import { fetchInstanceSkills, updateInstanceSkills, type InstanceSkill } from './skills-actions'
import type { Instance } from '@/types'

const PRESETS: Array<{
  id: 'gabi' | 'marcelle' | 'asana_full'
  label: string
  help: string
  skillIds: string[]
}> = [
  {
    id: 'gabi',
    label: 'Preset Gabi',
    help: 'Pacote comercial/executiva: tarefas, consultas, atas, acompanhamento e digest de e-mail.',
    skillIds: ['asana_task', 'asana_query', 'asana_update', 'asana_complete', 'asana_search', 'link_request', 'ata', 'gmail_digest'],
  },
  {
    id: 'marcelle',
    label: 'Preset Marcelle',
    help: 'Liga criacao, consulta, atualizacao e atas para rotina tecnica e acompanhamento.',
    skillIds: ['asana_task', 'asana_query', 'asana_update', 'asana_complete', 'asana_search', 'link_request', 'ata'],
  },
  {
    id: 'asana_full',
    label: 'Asana Completo',
    help: 'Ativa todas as skills operacionais de Asana disponiveis hoje.',
    skillIds: ['asana_task', 'asana_query', 'asana_update', 'asana_complete', 'asana_delete', 'asana_search', 'link_request', 'ata'],
  },
]

const CATEGORY_LABEL: Record<InstanceSkill['category'], string> = {
  core:  'Núcleo',
  asana: 'Asana',
  media: 'Mídia',
  email: 'E-mail',
}

const CATEGORY_BADGE: Record<InstanceSkill['category'], string> = {
  core:  'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-400',
  asana: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400',
  media: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400',
  email: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-400',
}

type CapabilityStatus = 'ready' | 'partial' | 'pending' | 'planned'

export function SkillsTab({ instanceId, instance }: { instanceId: string; instance: Partial<Instance> }) {
  const { toast }              = useToast()
  const [skills, setSkills]    = useState<InstanceSkill[]>([])
  const [dirty, setDirty]      = useState<Record<string, boolean>>({})
  const [loading, setLoading]  = useState(true)
  const [saving, startSaving]  = useTransition()

  useEffect(() => {
    fetchInstanceSkills(instanceId).then(s => {
      setSkills(s)
      setLoading(false)
    })
  }, [instanceId])

  const handleToggle = (id: string, next: boolean) => {
    setDirty(prev => ({ ...prev, [id]: next }))
    setSkills(prev => prev.map(s => s.id === id ? { ...s, enabled: next } : s))
  }

  const applyPreset = (presetId: (typeof PRESETS)[number]['id']) => {
    const preset = PRESETS.find(p => p.id === presetId)
    if (!preset) return

    const allowed = new Set(preset.skillIds)
    const nextDirty: Record<string, boolean> = {}

    setSkills(prev => prev.map(skill => {
      if (skill.always_on) return skill
      const nextEnabled = allowed.has(skill.id)
      nextDirty[skill.id] = nextEnabled
      return { ...skill, enabled: nextEnabled }
    }))

    setDirty(prev => ({ ...prev, ...nextDirty }))
    toast(`${preset.label} aplicado. Revise e salve as alteracoes.`, 'success')
  }

  const handleSave = () => {
    if (Object.keys(dirty).length === 0) return
    startSaving(async () => {
      const res = await updateInstanceSkills(instanceId, dirty)
      if (res.error) {
        toast(res.error, 'error')
      } else {
        toast(`${Object.keys(dirty).length} skill(s) atualizada(s).`, 'success')
        setDirty({})
      }
    })
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-16 bg-zinc-100 dark:bg-zinc-800 rounded-xl animate-pulse" />
        ))}
      </div>
    )
  }

  const grouped = skills.reduce<Record<InstanceSkill['category'], InstanceSkill[]>>(
    (acc, s) => { (acc[s.category] ??= []).push(s); return acc },
    { core: [], asana: [], media: [], email: [] },
  )

  const enabledSkills = new Set(
    skills.filter(skill => skill.enabled || skill.always_on).map(skill => skill.id)
  )

  const asanaReady = !!(instance.asana_access_token?.trim() && instance.asana_workspace_gid?.trim())
  const asanaStructured = !!(instance.asana_project_gid?.trim() && instance.asana_section_gid?.trim())
  const busyReplyReady = !!(instance.phone_primary?.trim() && instance.evolution_instance?.trim())
  const briefingsOn = !!(instance.briefing_morning || instance.briefing_afternoon || instance.briefing_evening)
  const pollingOn = !!instance.new_tasks_poll_minutes

  const capabilities: Array<{
    id: string
    label: string
    status: CapabilityStatus
    description: string
  }> = [
    {
      id: 'chat',
      label: 'Conversa geral',
      status: enabledSkills.has('chat') ? 'ready' : 'partial',
      description: 'Base do agente para responder pedidos gerais via Gemini.',
    },
    {
      id: 'media',
      label: 'Midia (audio e imagem)',
      status: enabledSkills.has('media') ? 'ready' : 'partial',
      description: 'Transcricao de audio e leitura de imagem, ja portada para a stack nova.',
    },
    {
      id: 'asana',
      label: 'Asana operacional',
      status: asanaReady && ['asana_task', 'asana_query', 'asana_update', 'asana_complete', 'asana_search'].some(id => enabledSkills.has(id))
        ? (asanaStructured ? 'ready' : 'partial')
        : 'partial',
      description: asanaStructured
        ? 'Criacao, consulta e atualizacao de tarefas com projeto e secao configurados.'
        : 'Asana depende de token/workspace e fica melhor com projeto/secao definidos.',
    },
    {
      id: 'ata',
      label: 'Ata de reuniao',
      status: enabledSkills.has('ata')
        ? (asanaStructured ? 'ready' : 'partial')
        : 'partial',
      description: 'Fluxo base existe. Fica mais confiavel quando projeto e secao do Asana estao completos.',
    },
    {
      id: 'briefings',
      label: 'Briefings Asana',
      status: asanaReady && briefingsOn ? 'ready' : 'partial',
      description: 'Resumo automatico de tarefas no horario configurado por instancia.',
    },
    {
      id: 'polling',
      label: 'Novas tarefas',
      status: asanaReady && pollingOn ? 'ready' : 'partial',
      description: 'Avisa por WhatsApp quando surgem novas tarefas atribuidas.',
    },
    {
      id: 'busy',
      label: 'Auto-reply ocupada',
      status: busyReplyReady ? 'partial' : 'pending',
      description: 'Fluxo do produto Gabi ainda precisa virar capability/toggle de primeira classe no painel.',
    },
    {
      id: 'drive_upload',
      label: 'Salvar no Drive',
      status: enabledSkills.has('drive_upload') ? 'partial' : 'pending',
      description: enabledSkills.has('drive_upload')
        ? 'Portado por instancia: midia com legenda "salva no drive" e atas de reuniao sobem pro Drive da conta conectada (depende do conector Google).'
        : 'Skill desligada. Ligue em "Midia" abaixo e conecte o Google para salvar arquivos no Drive.',
    },
    {
      id: 'gmail_digest',
      label: 'Digest de e-mail',
      status: enabledSkills.has('gmail_digest') ? 'partial' : 'pending',
      description: enabledSkills.has('gmail_digest')
        ? 'Backend portado: resumo diario as 08:00 classificado por IA. Roda quando o conector Google estiver conectado nesta instancia.'
        : 'Skill desligada. Ligue em "E-mail" abaixo e conecte o Google para receber o resumo diario.',
    },
  ]

  const dirtyCount = Object.keys(dirty).length

  const CAPABILITY_BADGE: Record<CapabilityStatus, string> = {
    ready: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
    partial: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
    pending: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
    planned: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400',
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Liga ou desliga cada habilidade só para esta instância. Skills marcadas como{' '}
            <span className="font-semibold">Sempre ativa</span> não podem ser desligadas.
          </p>
          {dirtyCount > 0 && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 transition-colors shrink-0"
            >
              {saving ? 'Salvando…' : `Salvar ${dirtyCount} alteração${dirtyCount > 1 ? 'ões' : ''}`}
            </button>
          )}
        </div>

        <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900 p-4">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(preset => (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset.id)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-violet-300 dark:hover:border-violet-700 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-3">
            Presets cobrem apenas as skills built-in disponiveis hoje. Itens como email, comercial ou equipe ainda dependem de custom skills e prompt da instância.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">Capabilities do produto Gabi</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Leitura operacional do que o produto real da Gabi precisa e do quanto esta instancia ja cobre hoje.
              </p>
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {capabilities.map(capability => (
              <div
                key={capability.id}
                className="rounded-lg border border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">{capability.label}</p>
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${CAPABILITY_BADGE[capability.status]}`}>
                    {capability.status.toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  {capability.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {(Object.keys(grouped) as InstanceSkill['category'][]).map(cat => (
        grouped[cat].length > 0 && (
          <section key={cat}>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2 px-1">
              {CATEGORY_LABEL[cat]}
            </h3>
            <div className="flex flex-col gap-1.5">
              {grouped[cat].map(skill => (
                <div
                  key={skill.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-100 dark:border-zinc-800"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">{skill.name}</p>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${CATEGORY_BADGE[skill.category]}`}>
                        {CATEGORY_LABEL[skill.category]}
                      </span>
                      {skill.always_on && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                          Sempre ativa
                        </span>
                      )}
                      {dirty[skill.id] !== undefined && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
                          Não salvo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{skill.description}</p>
                  </div>
                  <Toggle
                    checked={skill.enabled}
                    onChange={(next) => handleToggle(skill.id, next)}
                    disabled={skill.always_on}
                    ariaLabel={`Ativar ${skill.name}`}
                  />
                </div>
              ))}
            </div>
          </section>
        )
      ))}
    </div>
  )
}
