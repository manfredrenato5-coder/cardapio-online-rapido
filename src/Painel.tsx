import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Api, StoreLink } from './api'

/** Só nosso: digita o nome, cria a loja e já cai no cardápio dela. */
export default function Painel({ api, panel }: { api: Api; panel: string }) {
  const [stores, setStores] = useState<StoreLink[]>()
  const [state, setState] = useState<'ok' | 'denied' | 'offline'>('ok')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const load = useCallback(async () => {
    try { setStores(await api.listStores(panel)); setState('ok') }
    catch (e) { setState((e as Error).message === 'no_access' ? 'denied' : 'offline') }
  }, [api, panel])
  useEffect(() => { document.title = 'Criar loja'; void load() }, [load])

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('nome')).trim()
    if (!name) return setProblem('Escreva o nome da pizzaria.')
    if (busy) return
    setBusy(true); setProblem('')
    try { location.href = `/loja/${await api.createStore(panel, name)}/cardapio` }
    catch { setProblem('Não deu para criar. Confira sua internet e tente de novo.'); setBusy(false) }
  }

  if (state === 'denied') return <main className="wrap notice"><h1>Página não encontrada</h1><p>Confira se o endereço está completo.</p></main>
  if (state === 'offline' && !stores) return <main className="wrap notice"><h1>Não deu para abrir</h1><p>Confira sua internet.</p><button className="go" onClick={load}>Tentar de novo</button></main>
  return <main className="wrap page">
    <form className="box create" onSubmit={create}>
      <h1>Nova loja</h1>
      <label>Nome da pizzaria<input name="nome" maxLength={40} placeholder="Papa Pizza" required autoComplete="off" /></label>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <button className="go" disabled={busy}>{busy ? 'Criando…' : 'Criar loja'}</button>
    </form>
    {!!stores?.length && <section className="stores"><h2>Lojas criadas</h2>
      {stores.map(s => <a key={s.id} href={`/loja/${s.key}`}><span className="serif">{s.name}</span><span>Abrir</span></a>)}
    </section>}
  </main>
}
