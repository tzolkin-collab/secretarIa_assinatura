'use client'

import { CheckCircle2, Circle, Link2, AlertTriangle } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import type { Instance } from '@/types'

function statusLabel(instance: Instance) {
  const hasToken = !!instance.asana_access_token?.trim()
  const hasWorkspace = !!instance.asana_workspace_gid?.trim()
  const hasProject = !!instance.asana_project_gid?.trim()
  const hasSection = !!instance.asana_section_gid?.trim()

  if (hasToken && hasWorkspace && hasProject && hasSection) {
    return {
      tone: 'success' as const,
      title: 'Conector pronto',
      description: 'Token, workspace, projeto e seção configurados para fluxos de tarefas e atas.',
    }
  }
  if (hasToken && hasWorkspace) {
    return {
      tone: 'warning' as const,
      title: 'Conector parcial',
      description: 'Consultas básicas funcionam, mas alguns fluxos ainda dependem de projeto e seção.',
    }
  }
  return {
    tone: 'idle' as const,
    title: 'Conector pendente',
    description: 'Preencha ao menos token e workspace para habilitar integrações com o Asana.',
  }
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  description,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  placeholder?: string
  description?: string
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">{label}</label>
      <Input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {description && <p className="mt-1.5 text-xs text-zinc-400 dark:text-zinc-500">{description}</p>}
    </div>
  )
}

export function ConnectorsTab({
  instance,
  onChange,
}: {
  instance: Partial<Instance>
  onChange: (key: keyof Instance, value: string) => void
}) {
  const status = statusLabel(instance as Instance)
  const toneClasses =
    status.tone === 'success'
      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/40 dark:bg-emerald-950/20'
      : status.tone === 'warning'
        ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/20'
        : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900'

  const Icon =
    status.tone === 'success'
      ? CheckCircle2
      : status.tone === 'warning'
        ? AlertTriangle
        : Circle

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">Conectores da instância</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
          Configure as integrações que este bot usa para acessar dados reais.
        </p>
      </section>

      <section className={`rounded-xl border p-4 ${toneClasses}`}>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-white/80 dark:bg-zinc-950/50 flex items-center justify-center">
            <Link2 className="w-4 h-4 text-violet-500" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">Asana</p>
              <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                <Icon className="w-3.5 h-3.5" />
                {status.title}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{status.description}</p>
          </div>
        </div>
      </section>

      <section>
        <h4 className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">Asana por instância</h4>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
          Use estas credenciais quando esta instância tiver workspace, projeto ou seção próprios.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field
            label="Access Token"
            type="password"
            value={instance.asana_access_token ?? ''}
            onChange={value => onChange('asana_access_token', value)}
            description="Obrigatório para chamadas à API do Asana."
          />
          <Field
            label="Workspace GID"
            value={instance.asana_workspace_gid ?? ''}
            onChange={value => onChange('asana_workspace_gid', value)}
            description="Obrigatório para consultas e criação de tarefas."
          />
          <Field
            label="Project GID"
            value={instance.asana_project_gid ?? ''}
            onChange={value => onChange('asana_project_gid', value)}
            description="Recomendado para tarefas e rotinas deste cliente."
          />
          <Field
            label="Section GID"
            value={instance.asana_section_gid ?? ''}
            onChange={value => onChange('asana_section_gid', value)}
            description="Usado por fluxos que organizam atas ou tarefas em seção específica."
          />
          <Field
            label="User GID"
            value={instance.asana_user_gid ?? ''}
            onChange={value => onChange('asana_user_gid', value)}
            description="Opcional. Mantenha só se você precisar fixar um usuário específico."
          />
        </div>
      </section>
    </div>
  )
}
