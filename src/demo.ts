// Dados de exemplo guardados no navegador. Só entra em desenvolvimento, sem as chaves do Supabase.
import type { Api, Order, Product, Store, StoreLink } from './api'

type Shop = StoreLink & Store & { orders: (Order & { done: boolean })[] }
const KEY = 'cardapio-demo-2'
const sample = (id: number, name: string, description: string, price_cents: number, pic: string, is_drink = false): Product =>
  ({ id: `p${id}`, name, description, price_cents, is_drink, photo_url: `/exemplo/${pic}.svg` })
const shop = (key: string, name: string, products: Product[] = []): Shop => ({
  id: key, key, name, products, orders: [],
  tables: [1, 2, 3, 4, 5].map(number => ({ number, code: `${key}-${number}` })), online: `${key}-online`,
})
const initial = () => [shop('demo', 'Trattoria Exemplo', [
  sample(1, 'Margherita', 'Molho de tomate, muçarela fresca e manjericão.', 6800, 'margherita'),
  sample(2, 'Prosciutto e rúcula', 'Presunto cru, muçarela e rúcula.', 8400, 'prosciutto'),
  sample(3, 'Quatro queijos', 'Muçarela, gorgonzola, parmesão e provolone.', 7800, 'queijos'),
  sample(4, 'Burrata', 'Burrata cremosa, tomate-cereja, rúcula e azeite.', 6200, 'burrata'),
  sample(5, 'Tiramisù', 'Café, creme de mascarpone e cacau.', 3600, 'tiramisu'),
  sample(6, 'Vinho tinto', 'Taça de 150 ml, seleção da casa.', 3800, 'vinho', true),
  sample(7, 'Água com gás', 'Garrafa de 300 ml, com gelo e limão.', 1200, 'agua', true),
])]
const read = (): Shop[] => JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? initial()
const listeners = new Set<() => void>()
const change = (fn: (d: Shop[]) => void) => {
  const d = read()
  fn(d)
  localStorage.setItem(KEY, JSON.stringify(d))
  listeners.forEach(l => l())
}
addEventListener('storage', e => { if (e.key === KEY) listeners.forEach(l => l()) })
const find = (d: Shop[], key: string) => {
  const s = d.find(s => s.key === key)
  if (!s) throw new Error('no_access')
  return s
}
const edit = async (key: string, fn: (s: Shop) => void) => change(d => fn(find(d, key)))
const byTable = (d: Shop[], code: string) => {
  for (const s of d) if (code === `${s.id}-online`) return { s, t: { number: 0, code } }
  for (const s of d) for (const t of s.tables) if (t.code === code) return { s, t }
}
const secret = () => crypto.randomUUID().replaceAll('-', '')

export const demoApi: Api = {
  async getMenu(code) {
    const f = byTable(read(), code)
    return f ? { store: f.s.name, table: f.t.number || null, products: f.s.products } : null
  },
  async placeOrder(code, id, items, total, who) {
    change(d => {
      const f = byTable(d, code)
      if (!f) throw new Error('table_not_found')
      if (f.s.orders.some(o => o.id === id)) return
      const lines = items.map(i => ({ qty: i.qty, p: f.s.products.find(p => p.id === i.id) }))
      if (lines.some(l => !l.p) || lines.reduce((s, l) => s + l.qty * l.p!.price_cents, 0) !== total) throw new Error('menu_changed')
      f.s.orders.push({
        id, table_number: f.t.number, created_at: new Date().toISOString(), total_cents: total, confirmed: false, done: false,
        customer: who?.name ?? null, phone: who?.phone.replace(/\D/g, '') ?? null,
        items: lines.map(l => ({ name: l.p!.name, qty: l.qty })),
      })
    })
  },
  async orderStatus(ids) {
    return Object.fromEntries(read().flatMap(s => s.orders).filter(o => ids.includes(o.id))
      .map(o => [o.id, o.done ? 'done' : o.confirmed ? 'kitchen' : 'new']))
  },
  async listStores(panel) {
    if (panel !== 'demo') throw new Error('no_access')
    return read().toReversed()
  },
  async createStore(_panel, name) {
    const s = shop(secret(), name)
    change(d => { d.push(s) })
    return s.key
  },
  async loadStore(key) { const s = find(read(), key); return { ...s, online: `${s.id}-online` } },
  rename: (key, name) => edit(key, s => { s.name = name }),
  async saveProduct(key, { id, ...fields }, photo) {
    const photo_url = photo && await new Promise<string>((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(photo)
    })
    await edit(key, s => {
      const i = s.products.findIndex(p => p.id === id)
      const next: Product = { ...fields, id: id ?? secret(), photo_url: photo_url ?? s.products[i]?.photo_url ?? null }
      if (i >= 0) s.products[i] = next; else s.products.push(next)
    })
  },
  deleteProduct: (key, id) => edit(key, s => { s.products = s.products.filter(p => p.id !== id) }),
  addTable: key => edit(key, s => {
    const number = (s.tables.at(-1)?.number ?? 0) + 1
    s.tables.push({ number, code: `${s.id}-${number}` })
  }),
  removeTable: (key, number) => edit(key, s => { s.tables = s.tables.filter(t => t.number !== number) }),
  async listOrders(key) { return find(read(), key).orders.filter(o => !o.done) },
  confirmOrder: (key, id) => edit(key, s => { s.orders.find(o => o.id === id)!.confirmed = true }),
  setDone: (key, id, done) => edit(key, s => { s.orders.find(o => o.id === id)!.done = done }),
  watchOrders(_key, onChange, onLink) {
    listeners.add(onChange); onLink(true)
    return () => { listeners.delete(onChange) }
  },
}
