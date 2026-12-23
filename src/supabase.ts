import { createClient } from '@supabase/supabase-js'
import type { Api, Product } from './api'

type Row = Omit<Product, 'photo_url'> & { photo_path: string | null }

export function supabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const photos = sb.storage.from('fotos')
  const withUrl = ({ photo_path, ...p }: Row): Product =>
    ({ ...p, photo_url: photo_path && photos.getPublicUrl(photo_path).data.publicUrl })
  const call = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await sb.rpc(fn, args)
    if (error) throw new Error(error.message)
    return data
  }

  return {
    async getMenu(code) {
      const m = await call('get_menu', { p_code: code })
      return m && { ...m, products: m.products.map(withUrl) }
    },
    placeOrder: (code, id, items, total, who) => call('place_order', {
      p_code: code, p_order: id, p_items: items, p_total: total, p_name: who?.name ?? null, p_phone: who?.phone ?? null,
    }),
    orderStatus: ids => call('order_status', { p_orders: ids }),

    listStores: panel => call('panel_stores', { p_panel: panel }),
    createStore: (panel, name) => call('panel_create', { p_panel: panel, p_name: name }),

    async loadStore(k) {
      const s = await call('store_load', { p_key: k })
      return { ...s, products: s.products.map(withUrl) }
    },
    rename: (k, name) => call('store_rename', { p_key: k, p_name: name }),
    async saveProduct(k, d, photo) {
      let path: string | null = null
      if (photo) {
        path = await call('store_photo_slot', { p_key: k }) as string
        const { error } = await photos.upload(path, photo, { contentType: 'image/jpeg', cacheControl: '31536000' })
        if (error) throw new Error(error.message)
      }
      await call('store_save_product', {
        p_key: k, p_id: d.id ?? null, p_name: d.name, p_description: d.description,
        p_price: d.price_cents, p_drink: d.is_drink, p_photo: path,
      })
    },
    deleteProduct: (k, id) => call('store_delete_product', { p_key: k, p_id: id }),
    addTable: k => call('store_add_table', { p_key: k }),
    removeTable: (k, number) => call('store_remove_table', { p_key: k, p_number: number }),
    listOrders: k => call('store_orders', { p_key: k }),
    confirmOrder: (k, id) => call('store_confirm', { p_key: k, p_order: id }),
    setDone: (k, id, done) => call('store_done', { p_key: k, p_order: id, p_done: done }),
    watchOrders(k, onChange, onLink) {
      const channel = sb.channel(`loja-${k}`)
        .on('broadcast', { event: 'pedido' }, onChange)
        .subscribe(status => {
          onLink(status === 'SUBSCRIBED')
          if (status === 'SUBSCRIBED') onChange()
        })
      return () => { void sb.removeChannel(channel) }
    },
  }
}
