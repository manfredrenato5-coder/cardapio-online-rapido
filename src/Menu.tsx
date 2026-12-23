import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { Api, Menu as MenuData, Product } from './api'
import { Andamento, statusText, useTracking } from './Andamento'
import { brl } from './dinheiro'

type Cart = Record<string, number>
const messages: Record<string, string> = {
  menu_changed: 'O cardápio mudou agora há pouco. Confira o total e envie de novo.',
  too_many_orders: 'Há muitos pedidos abertos agora. Fale com a loja.',
  table_not_found: 'Este cardápio não vale mais. Fale com a loja.',
}

export function Menu({ api, code }: { api: Api; code: string }) {
  const key = `carrinho-${code}`
  const [menu, setMenu] = useState<MenuData | null>()
  const [failed, setFailed] = useState(false)
  const [cart, setCart] = useState<Cart>(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? '{}') } catch { return {} } })
  const [sending, setSending] = useState(false)
  const [following, setFollowing] = useState(false)
  const { list: orders, track, clearDone } = useTracking(api, code)
  const [problem, setProblem] = useState('')
  const [who, setWho] = useState({ name: '', phone: '' })
  // o mesmo número vale até o pedido ser aceito: tentar de novo não duplica
  const orderId = useRef<string>(undefined)

  const load = useCallback(async () => {
    setFailed(false)
    try { setMenu(await api.getMenu(code)) } catch { setFailed(true) }
  }, [api, code])
  useEffect(() => { void load() }, [load])
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(cart)) } catch { /* sem armazenamento, segue sem guardar */ } }, [cart, key])
  useEffect(() => { if (menu) document.title = `${menu.store} · ${menu.table ? `Mesa ${menu.table}` : 'Cardápio online'}` }, [menu])

  if (menu === null) return <main className="wrap notice"><h1>Cardápio não encontrado</h1><p>Peça para a loja o QR Code ou o link certo.</p></main>
  if (!menu) return failed
    ? <main className="wrap notice"><h1>Não deu para abrir o cardápio</h1><p>Confira sua internet.</p><button className="go" onClick={load}>Tentar de novo</button></main>
    : <p className="notice" role="status">Abrindo o cardápio…</p>

  const online = !menu.table
  const chosen = menu.products.filter(p => cart[p.id] > 0)
  const total = chosen.reduce((sum, p) => sum + p.price_cents * cart[p.id], 0)
  const add = (id: string, by: number) => {
    orderId.current = undefined
    setProblem('')
    setCart(c => ({ ...c, [id]: Math.min(99, Math.max(0, (c[id] ?? 0) + by)) }))
  }
  const summary = chosen.map(p => `${cart[p.id]}x ${p.name}`).join(', ')
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    const digits = who.phone.replace(/\D/g, '').length
    if (online && !who.name.trim()) return setProblem('Escreva seu nome.')
    if (online && (digits < 10 || digits > 13)) return setProblem('Escreva seu WhatsApp com DDD.')
    setSending(true); setProblem('')
    orderId.current ??= crypto.randomUUID()
    try {
      await api.placeOrder(code, orderId.current, chosen.map(p => ({ id: p.id, qty: cart[p.id] })), total, online ? who : undefined)
      track(orderId.current, summary)
      orderId.current = undefined
      setCart({}); setFollowing(true); scrollTo(0, 0)
    } catch (e) {
      const reason = (e as Error).message
      setProblem(messages[reason] ?? 'O pedido não foi enviado. Confira sua internet e toque de novo.')
      if (reason === 'menu_changed') { orderId.current = undefined; await load() }
    } finally { setSending(false) }
  }

  const food = menu.products.filter(p => !p.is_drink), drinks = menu.products.filter(p => p.is_drink)
  const section = (id: string, title: string, list: Product[]) => list.length > 0 &&
    <section className="sec" id={id}><h2>{title}</h2>{list.map(p => <Dish key={p.id} p={p} n={cart[p.id] ?? 0} add={add} />)}</section>

  return <>
    <header className="hero"><div className="wrap"><img src="/capa.svg" alt="" /><h1>{menu.store}</h1><p className="mesa serif">{online ? 'Pedido online' : `Mesa ${menu.table}`}</p></div></header>
    {following && orders.length > 0
      ? <Andamento list={orders} online={online} more={() => { clearDone(); setFollowing(false); void load() }} />
      : <>
          {orders.length > 0 && <button className="follow" onClick={() => { setFollowing(true); scrollTo(0, 0) }}>
            <span role="status">{orders.length > 1 ? `${orders.length} pedidos em andamento` : statusText(orders[0].status, online)}</span><span>Ver</span>
          </button>}
          {food.length > 0 && drinks.length > 0 && <nav className="jump" aria-label="Partes do cardápio"><div className="wrap"><a href="#comidas">Comidas</a><a href="#bebidas">Bebidas</a></div></nav>}
          <main className={online ? 'wrap menu far' : 'wrap menu'}>
            {section('comidas', 'Comidas', food)}{section('bebidas', 'Bebidas', drinks)}
            {!menu.products.length && <p className="notice">O cardápio ainda está sendo montado.</p>}
          </main>
          {(chosen.length > 0 || problem) && <div className="bar">
            {problem && <p className="wrap problem" role="alert">{problem}</p>}
            {chosen.length > 0 && <form className="wrap" onSubmit={send} noValidate>
              {online && <div className="who">
                <label>Seu nome<input value={who.name} onChange={e => { setProblem(''); setWho({ ...who, name: e.target.value }) }} maxLength={40} autoComplete="name" /></label>
                <label>Seu WhatsApp<input value={who.phone} onChange={e => { setProblem(''); setWho({ ...who, phone: e.target.value }) }} type="tel" maxLength={20} placeholder="11 91234-5678" autoComplete="tel" /></label>
              </div>}
              <div className="row"><div><strong className="total">{brl(total)}</strong><div className="sum soft">{summary}</div></div>
              <button className="go" disabled={sending}>{sending ? 'Enviando…' : 'Fazer pedido'}</button></div>
            </form>}
          </div>}
        </>}
  </>
}

function Dish({ p, n, add }: { p: Product; n: number; add: (id: string, by: number) => void }) {
  return <article className={p.photo_url ? 'dish' : 'dish plain'}>
    {p.photo_url && <img className="photo" src={p.photo_url} alt="" loading="lazy" width="104" height="104" />}
    <div>
      <h3>{p.name}</h3>{p.description && <p className="soft">{p.description}</p>}
      <div className="row"><span className="price">{brl(p.price_cents)}</span>
        <div className="qty">
          {n > 0 && <button onClick={() => add(p.id, -1)} aria-label={`Tirar ${p.name}`}>−</button>}
          {n > 0 && <span aria-live="polite">{n}</span>}
          <button key="mais" className={n ? 'go' : 'add'} onClick={() => add(p.id, 1)} aria-label={`Adicionar ${p.name}`}>{n ? '+' : 'Adicionar'}</button>
        </div>
      </div>
    </div>
  </article>
}
