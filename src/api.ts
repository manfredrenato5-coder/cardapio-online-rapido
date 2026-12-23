export type Product = {
  id: string; name: string; description: string; price_cents: number
  is_drink: boolean; photo_url: string | null
}
/** table nulo: é o link online, sem mesa. */
export type Menu = { store: string; table: number | null; products: Product[] }
export type Table = { number: number; code: string }
export type Store = { name: string; products: Product[]; tables: Table[]; online: string }
export type StoreLink = { id: string; name: string; key: string }
export type Order = {
  id: string; table_number: number; created_at: string; total_cents: number
  confirmed: boolean; customer: string | null; phone: string | null
  items: { name: string; qty: number }[]
}
/** new: enviado; kitchen: confirmado no balcão; done: a caminho. */
export type Status = 'new' | 'kitchen' | 'done'
/** Quem pediu pelo link online. */
export type Customer = { name: string; phone: string }
export type Draft = Pick<Product, 'name' | 'description' | 'price_cents' | 'is_drink'> & { id?: string }

/**
 * Não há login: a chave é o link. `code` é o QR da mesa, `key` o link da loja, `panel` o nosso link.
 * Erros esperados vêm em Error.message: no_access, table_not_found, menu_changed, too_many_orders, invalid_order, invalid_customer.
 */
export interface Api {
  getMenu(code: string): Promise<Menu | null>
  placeOrder(code: string, orderId: string, items: { id: string; qty: number }[], total: number, who?: Customer): Promise<void>
  /** Só devolve os pedidos que existem. */
  orderStatus(ids: string[]): Promise<Record<string, Status>>

  listStores(panel: string): Promise<StoreLink[]>
  /** Devolve a chave da loja nova. */
  createStore(panel: string, name: string): Promise<string>

  loadStore(key: string): Promise<Store>
  rename(key: string, name: string): Promise<void>
  saveProduct(key: string, draft: Draft, photo?: Blob): Promise<void>
  deleteProduct(key: string, id: string): Promise<void>
  addTable(key: string): Promise<void>
  removeTable(key: string, number: number): Promise<void>
  listOrders(key: string): Promise<Order[]>
  confirmOrder(key: string, orderId: string): Promise<void>
  setDone(key: string, orderId: string, done: boolean): Promise<void>
  /** Chama onChange a cada pedido novo ou alterado, e onLink quando a conexão cai ou volta. */
  watchOrders(key: string, onChange: () => void, onLink: (ok: boolean) => void): () => void
}

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key } = import.meta.env

/** Sem as chaves, só o modo de desenvolvimento funciona, com dados de exemplo no navegador. */
export const isDemo = import.meta.env.DEV && !(url && key)

export async function loadApi(): Promise<Api> {
  if (import.meta.env.DEV && !(url && key)) return (await import('./demo')).demoApi
  if (!url || !key) throw new Error('Faltam VITE_SUPABASE_URL e VITE_SUPABASE_KEY.')
  return (await import('./supabase')).supabaseApi(url, key)
}

/** Os QR Codes usam o endereço em que a tela da loja está aberta. */
export const site = location.origin
