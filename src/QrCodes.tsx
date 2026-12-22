import type { ReactNode } from 'react'
import { site, type Api, type Store, type Table } from './api'
import { useSave } from './aviso'
import { qrSvg } from './qr'

export function QrCodes({ api, storeKey, store, reload, next }: { api: Api; storeKey: string; store: Store; reload: () => Promise<void>; next: ReactNode }) {
  const { busy, run, toast } = useSave(reload)
  const { tables } = store
  const last = tables.at(-1)?.number ?? 0

  return <main className="wrap page">
    <div className="lead"><h1>QR Codes</h1><p className="soft">Um para cada mesa. Imprima e coloque na mesa certa.</p></div>
    <div className="acts">
      {last > 0 && <button className="go" onClick={() => print()}>Imprimir todos</button>}
      {last < 99 && <button disabled={busy} onClick={() => run(() => api.addTable(storeKey), `Mesa ${last + 1} criada.`)}>Adicionar mesa {last + 1}</button>}
      {last > 0 && <button disabled={busy} onClick={() => {
        if (confirm(`Remover a mesa ${last}? O QR Code impresso dela para de funcionar.`)) void run(() => api.removeTable(storeKey, last), `Mesa ${last} removida.`)
      }}>Remover mesa {last}</button>}
    </div>
    <div className="qrs">{tables.map(t => <Qr key={t.code} table={t} name={store.name} />)}</div>
    <div className="next">{next}</div>
    {toast}
  </main>
}

function Qr({ table, name }: { table: Table; name: string }) {
  const href = `${site}/m/${table.code}`
  return <a className="qr" href={href} target="_blank" rel="noreferrer">
    <span className="qr-name">{name}</span><span className="serif">Mesa {table.number}</span>
    <span className="code" dangerouslySetInnerHTML={{ __html: qrSvg(href) }} />
    <span>Aponte a câmera para pedir</span>
  </a>
}
