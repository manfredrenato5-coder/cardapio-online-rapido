import { lazy, StrictMode, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { isDemo, loadApi, type Api } from './api'
import { Menu } from './Menu'
import './estilo.css'

const Loja = lazy(() => import('./Loja'))
const Painel = lazy(() => import('./Painel'))

function readRouteKey(segment: string) {
  try {
    const key = decodeURIComponent(segment)
    return /^[\w-]+$/.test(key) ? key : undefined
  } catch {
    return undefined
  }
}

function Page({ api }: { api: Api }) {
  const [, kind, segment] = location.pathname.split('/')
  const key = segment && readRouteKey(segment)
  if (key) {
    if (kind === 'm') return <Menu api={api} code={key} />
    if (kind === 'loja') return <Loja api={api} storeKey={key} />
    if (kind === 'painel') return <Painel api={api} panel={key} />
  }
  return <main className="wrap notice"><h1>Cardápio digital</h1><p>Aponte a câmera para o QR Code da sua mesa.</p></main>
}

function App() {
  const [api, setApi] = useState<Api>()
  const [error, setError] = useState('')
  useEffect(() => { loadApi().then(setApi, e => setError(e.message)) }, [])
  const loading = <p className="notice" role="status">Carregando…</p>

  if (error) return <main className="wrap notice"><h1>Site ainda não configurado</h1><p>{error}</p></main>
  if (!api) return loading
  return <>
    <Suspense fallback={loading}><Page api={api} /></Suspense>
    {isDemo && <p className="demo">Modo de teste: <a href="/painel/demo">nosso painel</a>, <a href="/loja/demo">loja de exemplo</a>, <a href="/m/demo-1">mesa 1</a></p>}
  </>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
