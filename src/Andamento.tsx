import { useEffect, useRef, useState } from 'react'
import type { Api, Status } from './api'

export type Tracked = { id: string; sum: string; at: number; status: Status; doneAt?: number }
const HOUR = 3_600_000, KEEP_DONE = 120_000

/** Acompanha os pedidos feitos neste celular, mesmo se a página recarregar. */
export function useTracking(api: Api, code: string) {
  const key = `pedidos-${code}`
  const [list, setList] = useState<Tracked[]>(() => {
    try { return (JSON.parse(localStorage.getItem(key) ?? '[]') as Tracked[]).filter(t => Date.now() - t.at < 12 * HOUR) } catch { return [] }
  })
  const now = useRef(list)
  useEffect(() => {
    now.current = list
    try { localStorage.setItem(key, JSON.stringify(list)) } catch { /* sem armazenamento, acompanha só com a página aberta */ }
  }, [list, key])

  const active = list.length > 0
  useEffect(() => {
    if (!active) return
    const check = async () => {
      if (document.hidden) return
      const ids = now.current.map(t => t.id)
      let found: Record<string, Status>
      try { found = await api.orderStatus(ids) } catch { return }
      setList(l => l.flatMap(t => {
        if (!ids.includes(t.id)) return [t]
        const status = found[t.id]
        if (!status) return []
        const doneAt = status === 'done' ? t.doneAt ?? Date.now() : undefined
        // finalizado: a mensagem fica um pouco na tela e some
        return doneAt && Date.now() - doneAt > KEEP_DONE ? [] : [{ ...t, status, doneAt }]
      }))
    }
    void check()
    const timer = setInterval(check, 5000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [active, api])

  return {
    list,
    track: (id: string, sum: string) => setList(l => [...l.filter(t => t.status !== 'done'), { id, sum, at: Date.now(), status: 'new' }]),
    clearDone: () => setList(l => l.filter(t => t.status !== 'done')),
  }
}

export const statusText = (s: Status, online: boolean) => ({
  new: 'Pedido enviado',
  kitchen: 'Seu pedido foi para a cozinha',
  done: online ? 'Seu pedido está a caminho' : 'Seu pedido está indo até você',
})[s]
const steps: Status[] = ['new', 'kitchen', 'done']

export function Andamento({ list, online, more }: { list: Tracked[]; online: boolean; more: () => void }) {
  return <main className="wrap done">
    {list.map(t => <section className="track" key={t.id}>
      <h2 role="status">{statusText(t.status, online)}</h2>
      <div className="steps" aria-hidden="true">{steps.map((s, i) => <i key={s} className={i <= steps.indexOf(t.status) ? 'on' : ''} />)}</div>
      <p className="soft">{t.sum}</p>
      {online && t.status === 'new' && <p className="soft">A loja vai falar com você pelo WhatsApp.</p>}
    </section>)}
    <button onClick={more}>{list.every(t => t.status === 'done') ? 'Fazer novo pedido' : 'Pedir mais'}</button>
  </main>
}
