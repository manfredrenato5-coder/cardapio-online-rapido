import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { site, type Api, type Product, type Store } from './api'
import { useSave } from './aviso'
import { brl, parsePrice } from './dinheiro'

/** Reduz a foto para carregar rápido no celular do cliente. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 800 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('foto')), 'image/jpeg', 0.82))
}

export function Cardapio({ api, storeKey, store, reload, next }: { api: Api; storeKey: string; store: Store; reload: () => Promise<void>; next: ReactNode }) {
  const [editing, setEditing] = useState<Product>()
  const [formKey, setFormKey] = useState(0)
  const [showLink, setShowLink] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const { busy, run, warn, tell, toast } = useSave(reload)
  const { products } = store

  const edit = (p?: Product) => {
    setEditing(p); setFormKey(k => k + 1)
    if (p) requestAnimationFrame(() => form.current?.scrollIntoView({ block: 'center' }))
  }
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const name = String(f.get('nome')).trim(), price_cents = parsePrice(String(f.get('preco')))
    if (!name) return warn('Escreva o nome do produto.')
    if (!price_cents) return warn('Coloque um preço válido, como 45,00.')
    const file = f.get('foto') as File
    let photo: Blob | undefined
    if (file?.size) {
      try { photo = await shrink(file) } catch { return warn('Não consegui abrir esta foto. Use uma em JPG ou PNG.') }
    }
    const draft = { id: editing?.id, name, price_cents, description: String(f.get('descricao')).trim(), is_drink: f.get('tipo') === 'bebida' }
    if (await run(() => api.saveProduct(storeKey, draft, photo), `${name} está no cardápio.`)) edit()
  }
  const remove = async (p: Product) => {
    if (confirm(`Excluir ${p.name} do cardápio?`) && await run(() => api.deleteProduct(storeKey, p.id), 'Produto excluído.') && editing?.id === p.id) edit()
  }
  const link = `${site}/m/${store.online}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); tell('Link copiado. É só mandar para o cliente.') } catch { setShowLink(true) }
  }
  const rename = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('loja')).trim()
    if (!name) return warn('Escreva o nome da pizzaria.')
    void run(() => api.rename(storeKey, name), 'Nome salvo.')
  }

  return <main className="wrap page">
    <div className="lead"><h1>Cardápio</h1><p className="soft">Adicione os produtos, um por um.</p></div>
    <div className="admin">
      <form className="box product" key={formKey} ref={form} onSubmit={save}>
        <h2>{editing ? 'Editar produto' : 'Novo produto'}</h2>
        <label>{editing?.photo_url ? 'Trocar foto' : 'Foto'}<input name="foto" type="file" accept="image/*" /></label>
        <label>Nome<input name="nome" defaultValue={editing?.name} maxLength={60} required autoComplete="off" /></label>
        <label>Descrição<input name="descricao" defaultValue={editing?.description} maxLength={120} autoComplete="off" /></label>
        <label>Tipo<select name="tipo" defaultValue={editing?.is_drink ? 'bebida' : 'comida'}><option value="comida">Comida</option><option value="bebida">Bebida</option></select></label>
        <label>Preço (R$)<input name="preco" inputMode="decimal" placeholder="45,00" required autoComplete="off"
          defaultValue={editing && (editing.price_cents / 100).toFixed(2).replace('.', ',')} /></label>
        <button className="go" disabled={busy}>{busy ? 'Salvando…' : editing ? 'Salvar' : 'Adicionar ao cardápio'}</button>
        {editing && <button type="button" onClick={() => edit()}>Cancelar</button>}
      </form>
      <div>
        {products.map(p => <div className="prod" key={p.id}>
          {p.photo_url ? <img className="photo" src={p.photo_url} alt="" /> : <span className="photo" />}
          <div><h3>{p.name}</h3><span className="soft">{brl(p.price_cents)}</span></div>
          <div><button onClick={() => edit(p)} aria-label={`Editar ${p.name}`}>Editar</button><button onClick={() => remove(p)} disabled={busy} aria-label={`Excluir ${p.name}`}>Excluir</button></div>
        </div>)}
        {!products.length && <p className="soft">Os produtos que você adicionar aparecem aqui.</p>}
        {products.length > 0 && <div className="next">{next}
          <button className="btn" onClick={copy}>Copiar link do cardápio online</button>
          <p className="soft">Mande para quem quer pedir de longe. O pedido chega com o nome e o WhatsApp da pessoa.</p>
          {showLink && <input readOnly value={link} aria-label="Link do cardápio online" onFocus={e => e.target.select()} />}
        </div>}
      </div>
    </div>
    {products.length > 0 && <form className="box shop" key={store.name} onSubmit={rename}>
      <label>Nome da pizzaria<input name="loja" defaultValue={store.name} maxLength={40} required autoComplete="off" /></label>
      <button disabled={busy}>Trocar nome</button>
    </form>}
    {toast}
  </main>
}
