import { useEffect, useState } from 'react'
import type { Api, Order } from './api'

const clock = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
/** De onde veio o pedido: a mesa, ou o nome de quem pediu pelo link. */
const from = (o: Order) => o.table_number ? `Mesa ${o.table_number}` : `Online · ${o.customer}`
const send = (o: Order) => o.table_number ? 'Levar até a mesa' : 'Saiu para entrega'
const whats = (phone: string) => `https://wa.me/${phone.length <= 11 ? '55' : ''}${phone}`

export function Pedidos({ api, storeKey, orders, setOrders, refresh, sound, enableSound }: {
  api: Api; storeKey: string; orders?: Order[]; setOrders: (f: (o?: Order[]) => Order[] | undefined) => void
  refresh: () => Promise<void>; sound: boolean; enableSound: () => void
}) {
  const [last, setLast] = useState<Order>()
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!last) return
    const t = setTimeout(() => setLast(undefined), 8000)
    return () => clearTimeout(t)
  }, [last])

  const confirmOrder = async (o: Order) => {
    setProblem('')
    setOrders(list => list?.map(x => x.id === o.id ? { ...x, confirmed: true } : x))
    try { await api.confirmOrder(storeKey, o.id) } catch { setProblem(`${from(o)}: o pedido não foi confirmado. Tente de novo.`) }
    await refresh()
  }
  const finish = async (o: Order) => {
    setProblem('')
    setOrders(list => list?.filter(x => x.id !== o.id))
    try { await api.setDone(storeKey, o.id, true); setLast(o) }
    catch { setProblem(`${from(o)}: o pedido não foi finalizado. Tente de novo.`) }
    await refresh()
  }
  const undo = async (o: Order) => {
    setLast(undefined)
    try { await api.setDone(storeKey, o.id, false) } catch { setLast(o); setProblem('Não deu para desfazer. Tente de novo.') }
    await refresh()
  }

  return <main className="wrap page">
    <div className="lead row"><div><h1>Pedidos</h1><p className="soft">O mais antigo vem primeiro.</p></div>
      {!sound && <button className="go" onClick={enableSound}>Ativar som</button>}</div>
    {problem && <p className="problem" role="alert">{problem}</p>}
    {!orders ? <p role="status">Carregando…</p>
      : !orders.length ? <p className="soft empty">Nenhum pedido agora. Os novos aparecem aqui sozinhos.</p>
      : <div className="grid">{orders.map(o => <article className="box order" key={o.id}>
          <div className="row"><h2>{from(o)}</h2><time className="soft" dateTime={o.created_at}>{clock(o.created_at)}</time></div>
          {o.phone && <a className="btn" href={whats(o.phone)} target="_blank" rel="noreferrer">WhatsApp {o.phone}</a>}
          <ul>{o.items.map((i, n) => <li key={n}><b>{i.qty}x</b><span>{i.name}</span></li>)}</ul>
          {o.confirmed
            ? <><p className="cooking">Na cozinha</p><button key="levar" className="go" onClick={() => finish(o)} aria-label={`${send(o)}: ${from(o)}`}>{send(o)}</button></>
            : <button key="confirmar" className="go" onClick={() => confirmOrder(o)} aria-label={`Confirmar pedido: ${from(o)}`}>Confirmar pedido</button>}
        </article>)}</div>}
    {last && <div className="toast" role="status">{from(last)}: a caminho. <button onClick={() => undo(last)}>Desfazer</button></div>}
  </main>
}
