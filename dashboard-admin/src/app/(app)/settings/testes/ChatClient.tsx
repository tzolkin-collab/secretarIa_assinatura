'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Send, Plug, PlugZap, Sparkles, Info, AlertTriangle, Loader2, Activity, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { Instance } from '@/types'

type ChatMsg = { role: 'user' | 'bot' | 'system'; text: string; ts: number }
type Act = {
  id: number; kind: string; label: string; ts: number; turn: number
  detail?: string; pending?: boolean; code?: string; output?: string
}
type Props = { instances: Instance[]; wsBase: string }

const KIND_META: Record<string, { icon: React.ElementType; color: string }> = {
  intent:     { icon: Sparkles,      color: 'text-sky-500' },
  thinking:   { icon: Loader2,       color: 'text-amber-500' },
  tool:       { icon: Wrench,        color: 'text-sky-500' },
  info:       { icon: Info,          color: 'text-zinc-400' },
  error:      { icon: AlertTriangle, color: 'text-red-500' },
}

function argsToText(args: unknown): string | undefined {
  if (!args || typeof args !== 'object') return undefined
  const entries = Object.entries(args as Record<string, unknown>)
  if (entries.length === 0) return undefined
  return entries.map(([k, v]) => `${k}: ${String(v)}`).join(' · ')
}

export function ChatClient({ instances, wsBase }: Props) {
  const [instanceId, setInstanceId] = useState(instances[0]?.id ?? '')
  const [phone, setPhone] = useState('5511999990000')
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: 'system', text: 'Selecione uma instância e conecte para conversar.', ts: Date.now() },
  ])
  const [acts, setActs] = useState<Act[]>([])
  const [input, setInput] = useState('')
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const actBottomRef = useRef<HTMLDivElement>(null)
  const idRef = useRef(0)
  const turnRef = useRef(0)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])
  useEffect(() => { actBottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [acts])

  const addMessage = (role: ChatMsg['role'], text: string) =>
    setMessages(prev => [...prev, { role, text, ts: Date.now() }])

  type ActOpts = { detail?: string; pending?: boolean; code?: string; output?: string }
  const addAct = (kind: string, label: string, opts: ActOpts = {}) =>
    setActs(prev => [...prev, { id: ++idRef.current, kind, label, ts: Date.now(), turn: turnRef.current, ...opts }])

  const resolvePending = () =>
    setActs(prev => prev.map(a => (a.pending ? { ...a, pending: false } : a)))

  const handleEvent = useCallback((raw: string) => {
    let ev: { type: string; [k: string]: unknown }
    try {
      ev = JSON.parse(raw)
    } catch {
      // Texto puro = backend antigo (ainda não emite eventos de trace).
      addMessage('bot', raw)
      addAct('info', 'Resposta sem trace', { output: 'Recebi texto puro — o backend FastAPI provavelmente está com a versão antiga. Reinicie o processo do backend.' })
      return
    }

    switch (ev.type) {
      case 'user':
        break // já exibimos otimisticamente no envio
      case 'thinking':
        resolvePending()
        addAct('thinking', String(ev.label ?? 'Pensando…'), { pending: true })
        break
      case 'tool':
        resolvePending()
        addAct('tool', String(ev.name ?? 'ferramenta'), { detail: argsToText(ev.args) })
        break
      case 'tool_result':
        addAct('tool', `↳ ${ev.name ?? ''}`, { output: ev.result ? String(ev.result) : undefined })
        break
      case 'trace':
        addAct(String(ev.kind ?? 'info'), String(ev.label ?? ''), { detail: ev.detail ? String(ev.detail) : undefined })
        break
      case 'bot':
        resolvePending()
        addMessage('bot', String(ev.text ?? ''))
        break
      case 'error':
        resolvePending()
        addAct('error', String(ev.text ?? 'Erro'))
        addMessage('system', `Erro: ${ev.text ?? ''}`)
        break
      case 'done':
        resolvePending()
        break
    }
  }, [])

  const connect = useCallback(() => {
    if (!instanceId || !phone.trim()) return
    setConnecting(true)
    addMessage('system', `Conectando à instância ${instanceId}…`)

    const ws = new WebSocket(`${wsBase}/teste/ws/${instanceId}/${phone.trim()}`)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true); setConnecting(false)
      addMessage('system', 'Conectado. Pode começar a conversar.')
    }
    ws.onmessage = e => handleEvent(e.data)
    ws.onclose = () => {
      setConnected(false); setConnecting(false); wsRef.current = null
      addMessage('system', 'Desconectado.')
    }
    ws.onerror = () => { addMessage('system', 'Erro na conexão WebSocket.'); setConnecting(false) }
  }, [instanceId, phone, wsBase, handleEvent])

  const disconnect = () => wsRef.current?.close()

  const send = () => {
    const text = input.trim()
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    turnRef.current += 1
    addMessage('user', text)
    wsRef.current.send(text)
    setInput('')
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  }

  return (
    <div className="flex-1 flex gap-4 min-h-0">
      {/* Conversa */}
      <div className="flex-1 flex flex-col bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden min-h-0">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <select
            value={instanceId}
            onChange={e => setInstanceId(e.target.value)}
            disabled={connected}
            className="flex-1 min-w-0 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-50"
          >
            {instances.length === 0 && <option value="">Nenhuma instância</option>}
            {instances.map(i => <option key={i.id} value={i.id}>{i.name} ({i.id})</option>)}
          </select>
          <input
            type="text"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            disabled={connected}
            placeholder="Telefone fictício"
            className="w-40 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-50"
          />
          {connected ? (
            <Button variant="danger" size="sm" onClick={disconnect}><PlugZap className="w-4 h-4" />Desconectar</Button>
          ) : (
            <Button size="sm" onClick={connect} loading={connecting} disabled={!instanceId}><Plug className="w-4 h-4" />Conectar</Button>
          )}
        </div>

        {/* Mensagens */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-0">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : m.role === 'system' ? 'justify-center' : 'justify-start'}`}>
              {m.role === 'system' ? (
                <span className="text-xs text-zinc-400 dark:text-zinc-500">{m.text}</span>
              ) : (
                <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-violet-600 text-white rounded-br-sm'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-bl-sm'
                }`}>{m.text}</div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="flex items-end gap-2 px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKey}
            disabled={!connected}
            placeholder={connected ? 'Digite uma mensagem… (Enter para enviar)' : 'Conecte primeiro'}
            rows={1}
            className="flex-1 resize-none rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-40 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            style={{ maxHeight: '120px' }}
            onInput={e => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px` }}
          />
          <Button size="sm" onClick={send} disabled={!connected || !input.trim()} className="shrink-0"><Send className="w-4 h-4" /></Button>
        </div>
      </div>

      {/* Painel de atividade */}
      <aside className="w-[380px] shrink-0 flex flex-col bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden min-h-0">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <Activity className="w-4 h-4 text-violet-500" />
          <span className="text-sm font-semibold text-zinc-900 dark:text-white">O que o bot faz</span>
        </div>
        <div className="flex-1 overflow-y-auto p-3 min-h-0">
          {acts.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center px-6">
              <p className="text-xs text-zinc-400 dark:text-zinc-500 leading-relaxed">
                O raciocínio do bot, a classificação de intenção e as ferramentas chamadas aparecem aqui a cada mensagem.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {acts.map((a, i) => {
                const meta = KIND_META[a.kind] ?? KIND_META.info
                const Icon = meta.icon
                const newTurn = i !== 0 && acts[i - 1].turn !== a.turn
                return (
                  <div key={a.id}>
                    {newTurn && <div className="my-2 border-t border-dashed border-zinc-100 dark:border-zinc-800" />}
                    <div className="flex items-start gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${meta.color} ${a.pending ? 'animate-spin' : ''}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug break-words">{a.label}</p>
                        {a.detail && <p className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-0.5 break-words">{a.detail}</p>}
                        {a.code && (
                          <pre className="mt-1 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 rounded-md p-2 overflow-x-auto whitespace-pre-wrap">{a.code}</pre>
                        )}
                        {a.output && (
                          <pre className="mt-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-md p-2 overflow-x-auto whitespace-pre-wrap">{a.output}</pre>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={actBottomRef} />
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
