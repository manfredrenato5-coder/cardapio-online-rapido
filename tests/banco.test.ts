import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest'

// Postgres de verdade, em memória. Só o que o Supabase já traz pronto é imitado aqui.
const db = new PGlite()
let panel = '', ana: any, beto: any, pizza = '', wine = '', betoPizza = ''

const call = async (fn: string, ...args: unknown[]) =>
  (await db.query<any>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) r`, args)).rows[0].r
const order = (code: string, items: unknown, total: number, id: string | null = randomUUID()) =>
  call('place_order', code, id, JSON.stringify(items), total)
const save = (key: string, name: string, price: number, drink = false, id: string | null = null, photo: string | null = null) =>
  call('store_save_product', key, id, name, '', price, drink, photo)
const load = async (s: any) => ({ ...s, ...(await call('store_load', s.key)) })
// um erro encerra a transação; o savepoint deixa o teste continuar
const fails = async (run: () => Promise<unknown>, message: RegExp) => {
  await db.exec('savepoint s')
  await expect(run()).rejects.toThrow(message)
  await db.exec('rollback to s')
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema storage; create schema realtime;
    create table realtime.sent (event text, topic text, private boolean);
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
      language sql as $$ insert into realtime.sent values (event, topic, private) $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage, public to anon, authenticated;
    grant all on storage.objects to anon;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `)
  const out = await db.exec(readFileSync('supabase/migrations/001_cardapio.sql', 'utf8'))
  panel = (out.at(-1)!.rows[0] as any).endereco_do_nosso_painel.replace('/painel/', '')
  await db.exec('set role anon')
  await call('panel_create', panel, '  Papa Pizza ')
  await call('panel_create', panel, 'Pizza do Beto')
  const stores = await call('panel_stores', panel)
  const find = (n: string) => stores.find((s: any) => s.name === n)
  await save(find('Papa Pizza').key, 'Margherita', 6800)
  await save(find('Papa Pizza').key, 'Vinho', 3800, true)
  await save(find('Pizza do Beto').key, 'Calabresa', 4500)
  ana = await load(find('Papa Pizza')); beto = await load(find('Pizza do Beto'))
  pizza = ana.products.find((p: any) => p.name === 'Margherita').id
  wine = ana.products.find((p: any) => p.name === 'Vinho').id
  betoPizza = beto.products[0].id
}, 60_000)
beforeEach(() => db.exec('begin'))
afterEach(() => db.exec('rollback'))
const code = (s: any, n = 2) => s.tables.find((t: any) => t.number === n).code

test('digitar o nome cria a loja com 5 mesas e devolve a chave dela', async () => {
  expect((await call('store_load', await call('panel_create', panel, 'Nova'))).name).toBe('Nova')
  expect(ana.name).toBe('Papa Pizza')
  expect(ana.key).toMatch(/^[0-9a-f]{64}$/)
  expect(ana.key).not.toBe(beto.key)
  expect(ana.tables.map((t: any) => t.number)).toEqual([1, 2, 3, 4, 5])
  expect(new Set([...ana.tables, ...beto.tables].map((t: any) => t.code)).size).toBe(10)
})

test('sem o link do painel não cria nem lista lojas', async () => {
  for (const bad of ['', 'x', ana.key, null]) {
    await fails(() => call('panel_stores', bad), /no_access/)
    await fails(() => call('panel_create', bad, 'Intruso'), /no_access/)
  }
  await fails(() => call('panel_create', panel, '   '), /check constraint/)
})

test('o QR da mesa traz só o cardápio daquela loja, sem o link secreto', async () => {
  const m = await call('get_menu', code(ana))
  expect([m.store, m.table]).toEqual(['Papa Pizza', 2])
  expect(m.products.map((p: any) => p.name).sort()).toEqual(['Margherita', 'Vinho'])
  expect(JSON.stringify(m)).not.toContain(ana.key)
  expect(await call('get_menu', 'nao-existe')).toBeNull()
})

test('pedido chega na loja certa, com mesa, itens, total e aviso', async () => {
  await order(code(ana), [{ id: pizza, qty: 2 }, { id: wine, qty: 1 }], 17400)
  const [o] = await call('store_orders', ana.key)
  expect([o.table_number, o.total_cents]).toEqual([2, 17400])
  expect(o.items).toEqual([{ name: 'Margherita', qty: 2 }, { name: 'Vinho', qty: 1 }])
  expect(await call('store_orders', beto.key)).toEqual([])
  await db.exec('reset role')
  expect((await db.query('select * from realtime.sent')).rows).toEqual([{ event: 'pedido', topic: `loja-${ana.key}`, private: false }])
  await db.exec('set role anon')
})

test('reenviar o mesmo pedido não duplica', async () => {
  const id = randomUUID()
  await order(code(ana), [{ id: pizza, qty: 1 }], 6800, id)
  await order(code(ana), [{ id: pizza, qty: 1 }], 6800, id)
  const list = await call('store_orders', ana.key)
  expect([list.length, list[0].items.length]).toEqual([1, 1])
})

test('recusa total falso, produto de outra loja, quantidade inválida e mesa inexistente', async () => {
  const c = code(ana)
  await fails(() => order(c, [{ id: pizza, qty: 1 }], 1), /menu_changed/)
  await fails(() => order(c, [{ id: betoPizza, qty: 1 }], 4500), /menu_changed/)
  for (const qty of [0, -1, 100, null]) await fails(() => order(c, [{ id: pizza, qty }], 6800), /invalid_order/)
  await fails(() => order(c, [], 0), /invalid_order/)
  await fails(() => order(c, null, 0), /invalid_order/)
  await fails(() => order(c, [{ id: pizza, qty: 1 }], 6800, null), /invalid_order/)
  await fails(() => order(c, [{ id: pizza, qty: 1 }, { id: pizza, qty: 1 }], 13600), /invalid_order/)
  await fails(() => order('nao-existe', [{ id: pizza, qty: 1 }], 6800), /table_not_found/)
})

test('freia excesso de pedidos abertos na mesma mesa', async () => {
  for (let i = 0; i < 30; i++) await order(code(ana), [{ id: wine, qty: 1 }], 3800)
  await fails(() => order(code(ana), [{ id: wine, qty: 1 }], 3800), /too_many_orders/)
})

test('ninguém acessa tabela nem função interna direto', async () => {
  for (const t of ['panel', 'stores', 'tables', 'products', 'orders', 'order_items', 'photo_slots'])
    await fails(() => db.query(`select * from ${t}`), /permission denied/)
  for (const f of [`store_of('x')`, `check_panel('x')`, 'new_secret()'])
    await fails(() => db.query(`select ${f}`), /permission denied/)
})

test('o código da mesa não abre o painel da loja', async () => {
  for (const bad of [code(ana), '', null]) {
    await fails(() => call('store_load', bad), /no_access/)
    await fails(() => call('store_orders', bad), /no_access/)
    await fails(() => call('store_photo_slot', bad), /no_access/)
  }
})

test('uma loja não muda a outra', async () => {
  const id = randomUUID()
  await order(code(beto), [{ id: betoPizza, qty: 1 }], 4500, id)
  await fails(() => call('store_done', ana.key, id, true), /not_found/)
  await fails(() => save(ana.key, 'x', 1, false, betoPizza), /not_found/)
  await call('store_delete_product', ana.key, betoPizza)
  await call('store_remove_table', ana.key, 5)
  const after = await load(beto)
  expect([after.products.length, after.tables.length]).toEqual([1, 5])
  expect((await call('store_orders', beto.key)).length).toBe(1)
})

test('loja muda nome e mesas, conclui e desfaz pedido', async () => {
  const id = randomUUID()
  await order(code(ana), [{ id: pizza, qty: 1 }], 6800, id)
  await call('store_done', ana.key, id, true)
  expect(await call('store_orders', ana.key)).toEqual([])
  await call('store_done', ana.key, id, false)
  expect((await call('store_orders', ana.key)).length).toBe(1)
  await call('store_rename', ana.key, 'Papa Pizza Centro')
  await call('store_add_table', ana.key)
  const s = await load(ana)
  expect([s.name, s.tables.at(-1).number]).toEqual(['Papa Pizza Centro', 6])
})

test('mudar ou excluir o produto não altera pedido antigo', async () => {
  await order(code(ana), [{ id: pizza, qty: 1 }], 6800)
  await save(ana.key, 'Outro nome', 9900, false, pizza)
  await call('store_delete_product', ana.key, pizza)
  const [o] = await call('store_orders', ana.key)
  expect([o.total_cents, o.items[0].name]).toEqual([6800, 'Margherita'])
})

test('foto só entra com autorização da loja, e só na loja dona', async () => {
  const put = (path: string) => db.query(`insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [path])
  await fails(() => put(`${ana.id}/qualquer.jpg`), /row-level security/)
  const path = await call('store_photo_slot', ana.key)
  await put(path)
  await fails(() => save(beto.key, 'x', 100, false, null, path), /invalid_photo/)
  await save(ana.key, 'Margherita', 6800, false, pizza, path)
  await save(ana.key, 'Margherita', 7000, false, pizza)
  expect((await load(ana)).products.find((p: any) => p.id === pizza).photo_path).toBe(path)
})

const far = (s: any, name: string | null, phone: string | null, items: unknown = [{ id: pizza, qty: 1 }], total = 6800) =>
  call('place_order', s.online, randomUUID(), JSON.stringify(items), total, name, phone)

test('pedido online chega com nome e WhatsApp, sem mesa', async () => {
  expect((await call('get_menu', ana.online)).table).toBeNull()
  await far(ana, ' Maria ', '(11) 91234-5678')
  const [o] = await call('store_orders', ana.key)
  expect([o.table_number, o.customer, o.phone]).toEqual([0, 'Maria', '11912345678'])
  expect(await call('store_orders', beto.key)).toEqual([])
})

test('pedido online exige nome e WhatsApp; o da mesa ignora os dois', async () => {
  for (const [n, p] of [[null, '11912345678'], ['  ', '11912345678'], ['Maria', null], ['Maria', '123'], ['x'.repeat(41), '11912345678']])
    await fails(() => far(ana, n!, p!), /invalid_customer/)
  await call('place_order', code(ana), randomUUID(), JSON.stringify([{ id: pizza, qty: 1 }]), 6800, 'Maria', '11912345678')
  const [o] = await call('store_orders', ana.key)
  expect([o.table_number, o.customer, o.phone]).toEqual([2, null, null])
})

test('o link online não vira mesa, não abre a loja e não some ao remover mesas', async () => {
  expect(ana.tables.some((t: any) => t.code === ana.online)).toBe(false)
  await fails(() => call('store_load', ana.online), /no_access/)
  for (const n of [0, 1, 2, 3, 4, 5]) await call('store_remove_table', ana.key, n)
  await call('store_add_table', ana.key)
  const s = await load(ana)
  expect([s.online, s.tables.map((t: any) => t.number)]).toEqual([ana.online, [1]])
})

test('andamento: enviado, cozinha, a caminho, e desfazer volta', async () => {
  const id = randomUUID()
  await order(code(ana), [{ id: pizza, qty: 1 }], 6800, id)
  const status = async () => (await call('order_status', [id]))[id]
  expect(await status()).toBe('new')
  await fails(() => call('store_confirm', beto.key, id), /not_found/)
  await fails(() => call('store_confirm', code(ana), id), /no_access/)
  await call('store_confirm', ana.key, id)
  expect(await status()).toBe('kitchen')
  expect((await call('store_orders', ana.key))[0].confirmed).toBe(true)
  await call('store_done', ana.key, id, true)
  expect(await status()).toBe('done')
  await call('store_done', ana.key, id, false)
  expect(await status()).toBe('kitchen')
  expect(await call('order_status', [randomUUID()])).toEqual({})
})
