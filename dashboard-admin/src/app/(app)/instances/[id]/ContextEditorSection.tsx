'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { Database, RefreshCw, Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { useToast } from '@/contexts/ToastContext'

type Scope = 'instance' | 'conversation'

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function parseValue(raw: string): unknown {
  const text = raw.trim()
  if (!text) return ''
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function ContextEditorSection({
  instanceId,
  defaultConversation,
}: {
  instanceId: string
  defaultConversation?: string
}) {
  const { toast } = useToast()
  const [scope, setScope] = useState<Scope>('instance')
  const [conversation, setConversation] = useState(defaultConversation ?? '')
  const [entries, setEntries] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [selectedKey, setSelectedKey] = useState('')
  const [valueText, setValueText] = useState('')
  const [ttlSeconds, setTtlSeconds] = useState('')
  const [pending, startTransition] = useTransition()

  const canLoad = useMemo(
    () => scope === 'instance' || !!conversation.trim(),
    [scope, conversation],
  )

  async function loadContext() {
    if (!canLoad) {
      setEntries({})
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const params = new URLSearchParams({ scope })
      if (scope === 'conversation') params.set('conversation', conversation.trim())
      const res = await fetch(`/api/instances/${instanceId}/context?${params.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Erro ao carregar contexto')
      setEntries(data)
      if (selectedKey && !(selectedKey in data)) {
        setSelectedKey('')
        setValueText('')
      }
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Erro ao carregar contexto', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadContext()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instanceId, scope])

  useEffect(() => {
    if (!selectedKey) return
    setValueText(pretty(entries[selectedKey]))
  }, [entries, selectedKey])

  const handleSave = () => {
    if (!selectedKey.trim()) {
      toast('Informe uma chave para salvar no contexto.', 'error')
      return
    }
    if (scope === 'conversation' && !conversation.trim()) {
      toast('Informe um identificador de conversa para editar este escopo.', 'error')
      return
    }

    startTransition(async () => {
      try {
        const res = await fetch(`/api/instances/${instanceId}/context/${encodeURIComponent(selectedKey.trim())}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scope,
            conversation: scope === 'conversation' ? conversation.trim() : undefined,
            ttl_seconds: ttlSeconds.trim() ? Number(ttlSeconds) : undefined,
            value: parseValue(valueText),
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || 'Erro ao salvar contexto')
        toast('Contexto salvo.', 'success')
        await loadContext()
      } catch (e: unknown) {
        toast(e instanceof Error ? e.message : 'Erro ao salvar contexto', 'error')
      }
    })
  }

  const handleDelete = (key: string) => {
    if (!confirm(`Remover a chave "${key}" deste escopo?`)) return
    startTransition(async () => {
      try {
        const params = new URLSearchParams({ scope })
        if (scope === 'conversation') params.set('conversation', conversation.trim())
        const res = await fetch(
          `/api/instances/${instanceId}/context/${encodeURIComponent(key)}?${params.toString()}`,
          { method: 'DELETE' },
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || 'Erro ao remover contexto')
        if (selectedKey === key) {
          setSelectedKey('')
          setValueText('')
        }
        toast('Chave removida.', 'success')
        await loadContext()
      } catch (e: unknown) {
        toast(e instanceof Error ? e.message : 'Erro ao remover contexto', 'error')
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">Escopo do contexto</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
          Veja e edite a memória compartilhada da instância ou a memória de uma conversa específica.
        </p>
        <div className="grid sm:grid-cols-[180px_1fr] gap-3">
          <select
            value={scope}
            onChange={e => setScope(e.target.value as Scope)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 px-3 py-2"
          >
            <option value="instance">Instância</option>
            <option value="conversation">Conversa</option>
          </select>
          <div className="flex gap-2">
            <Input
              value={conversation}
              onChange={e => setConversation(e.target.value)}
              placeholder="Telefone ou id da conversa"
              disabled={scope !== 'conversation'}
            />
            <Button variant="secondary" onClick={loadContext} loading={loading}>
              <RefreshCw className="w-4 h-4" />
              Recarregar
            </Button>
          </div>
        </div>
      </section>

      <section className="grid lg:grid-cols-[1.1fr_1fr] gap-4">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
            <Database className="w-4 h-4 text-violet-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-white">Chaves atuais</span>
          </div>
          <div className="p-3">
            {loading ? (
              <div className="text-sm text-zinc-400 dark:text-zinc-500 px-2 py-8 text-center">Carregando contexto...</div>
            ) : !canLoad ? (
              <div className="text-sm text-zinc-400 dark:text-zinc-500 px-2 py-8 text-center">Informe a conversa para carregar este escopo.</div>
            ) : Object.keys(entries).length === 0 ? (
              <div className="text-sm text-zinc-400 dark:text-zinc-500 px-2 py-8 text-center">Nenhuma chave neste escopo.</div>
            ) : (
              <div className="flex flex-col gap-2">
                {Object.entries(entries).map(([key, value]) => (
                  <div
                    key={key}
                    className={`rounded-lg border px-3 py-2 ${
                      selectedKey === key
                        ? 'border-violet-300 dark:border-violet-700 bg-violet-50/60 dark:bg-violet-950/20'
                        : 'border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedKey(key)
                          setValueText(pretty(value))
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">{key}</p>
                        <pre className="mt-1 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 whitespace-pre-wrap break-words">
                          {pretty(value)}
                        </pre>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(key)}
                        className="p-1.5 rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Remover chave"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">Editar chave</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Valor em JSON quando fizer sentido; se não for JSON válido, salva como texto simples.
            </p>
          </div>
          <Input
            value={selectedKey}
            onChange={e => setSelectedKey(e.target.value)}
            placeholder="nome_da_chave"
          />
          <Textarea
            rows={12}
            value={valueText}
            onChange={e => setValueText(e.target.value)}
            placeholder='{"status":"ativo"}'
            className="font-mono text-xs"
          />
          <Input
            type="number"
            value={ttlSeconds}
            onChange={e => setTtlSeconds(e.target.value)}
            placeholder="TTL em segundos (opcional)"
          />
          <div className="flex justify-end">
            <Button onClick={handleSave} loading={pending}>
              <Save className="w-4 h-4" />
              Salvar contexto
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
