import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Api, Order, Store } from './api'
import { Pedidos } from './Pedidos'
import { Cardapio } from './Cardapio'
import { QrCodes } from './QrCodes'

/** Tela da loja. Quem tem o link entra direto. */
export default function Loja({ api, storeKey }: { api: Api; storeKey: string }) {
  const [store, setStore] = useState<Store>()
  const [failed, setFailed] = useState<'denied' | 'offline'>()
  const [page, setPage] = useState(currentPage)
  const load = useCallback(async () => { setStore(await api.loadStore(storeKey)); setFailed(undefined) }, [api, storeKey])
  const firstLoad = useCallback(() => load().catch(e => setFailed(e.message === 'no_access' ? 'denied' : 'offline')), [load])
  useEffect(() => { void firstLoad() }, [firstLoad])
  const { orders, online, denied, refresh, setOrders } = useOrders(api, storeKey)
  const { sound, enable } = useBell(orders)

  useEffect(() => {
    const back = () => setPage(currentPage())
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    if (store) document.title = `${orders?.length ? `(${orders.length}) ` : ''}${titles[page]} · ${store.name}`
  }, [orders, page, store])
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    history.pushState(null, '', e.currentTarget.href); setPage(currentPage()); scrollTo(0, 0)
  }

  if (failed === 'denied' || denied) return <main className="wrap notice"><h1>Loja não encontrada</h1><p>Confira se o endereço está completo.</p></main>
  if (failed && !store) return <main className="wrap notice"><h1>Não deu para abrir a loja</h1><p>Confira sua internet.</p><button className="go" onClick={firstLoad}>Tentar de novo</button></main>
  if (!store) return <p className="notice" role="status">Carregando…</p>
  const base = `/loja/${storeKey}`
  return <>
    <header className="staff"><div className="wrap">
      <span className="serif name">{store.name}</span>
      <nav>
        <a href={`${base}/cardapio`} onClick={go} aria-current={page === 'cardapio' ? 'page' : undefined}>Cardápio</a>
        <a href={`${base}/qrcodes`} onClick={go} aria-current={page === 'qrcodes' ? 'page' : undefined}>QR Codes</a>
        <a href={base} onClick={go} aria-current={page === 'pedidos' ? 'page' : undefined}>Pedidos {!!orders?.length && <span className="badge">{orders.length}</span>}</a>
      </nav>
    </div></header>
    {!online && <p className="offline" role="alert">Sem conexão. Tentando de novo. Pedidos novos podem demorar a aparecer.</p>}
    {page === 'cardapio' && <Cardapio api={api} storeKey={storeKey} store={store} reload={load}
      next={<a className="btn go" href={`${base}/qrcodes`} onClick={go}>Cardápio pronto, ver QR Codes</a>} />}
    {page === 'qrcodes' && <QrCodes api={api} storeKey={storeKey} store={store} reload={load}
      next={<a className="btn go" href={base} onClick={go}>Tudo pronto, abrir pedidos</a>} />}
    {page === 'pedidos' && <Pedidos api={api} storeKey={storeKey} orders={orders} setOrders={setOrders} refresh={refresh} sound={sound} enableSound={enable} />}
  </>
}
const titles = { cardapio: 'Cardápio', qrcodes: 'QR Codes', pedidos: 'Pedidos' }
const currentPage = () => (location.pathname.match(/\/(cardapio|qrcodes)\/?$/)?.[1] ?? 'pedidos') as keyof typeof titles

function useOrders(api: Api, key: string) {
  const [orders, setOrders] = useState<Order[]>()
  const [loaded, setLoaded] = useState(true)
  const [linked, setLinked] = useState(true)
  const [denied, setDenied] = useState(false)
  const last = useRef(0)
  const refresh = useCallback(async () => {
    const mine = ++last.current
    try {
      const list = await api.listOrders(key)
      if (mine === last.current) { setOrders(list); setLoaded(true) }
    } catch (e) {
      if ((e as Error).message === 'no_access') setDenied(true)
      else if (mine === last.current) setLoaded(false)
    }
  }, [api, key])
  useEffect(() => {
    void refresh()
    const stop = api.watchOrders(key, refresh, setLinked)
    // reserva para quando o aviso em tempo real falhar ou o aparelho dormir
    const timer = setInterval(refresh, 15_000)
    const wake = () => { if (!document.hidden) void refresh() }
    addEventListener('online', wake); document.addEventListener('visibilitychange', wake)
    return () => { stop(); clearInterval(timer); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake) }
  }, [api, key, refresh])
  return { orders, setOrders, refresh, online: loaded && linked, denied }
}

/** Toca quando aparece um pedido que ainda não tinha sido visto. O navegador exige um toque antes. */
function useBell(orders?: Order[]) {
  const audio = useRef<AudioContext>(undefined)
  const seen = useRef<Set<string>>(undefined)
  const [sound, setSound] = useState(false)
  const ring = useCallback(() => {
    const a = audio.current
    if (!a) return
    for (const [at, hz] of [[0, 800], [0.2, 1050], [0.6, 800], [0.8, 1050]]) {
      const o = a.createOscillator(), g = a.createGain()
      o.frequency.value = hz; g.gain.value = 0.25
      o.connect(g).connect(a.destination)
      o.start(a.currentTime + at); o.stop(a.currentTime + at + 0.16)
    }
  }, [])
  useEffect(() => {
    if (!orders) return
    if (seen.current && orders.some(o => !seen.current!.has(o.id))) ring()
    seen.current ??= new Set()
    orders.forEach(o => seen.current!.add(o.id))
  }, [orders, ring])
  const enable = async () => { audio.current ??= new AudioContext(); await audio.current.resume(); setSound(true); ring() }
  return { sound, enable }
}
