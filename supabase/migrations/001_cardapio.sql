-- Cardápio digital por mesa, sem login.
-- Ninguém acessa tabela direto. Tudo passa pelas funções abaixo, e a chave é o link:
--   cliente: código da mesa (QR Code)   loja: link secreto da loja   nós: link secreto do painel

create function public.new_secret() returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

-- uma linha só: a chave do nosso painel de criar lojas
create table public.panel (
  only_one boolean primary key default true check (only_one),
  key text not null default public.new_secret()
);
insert into public.panel default values;

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  key text not null unique default public.new_secret(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  -- 0 não é mesa: é o link do cardápio online, para pedir de longe
  number int not null check (number between 0 and 99),
  -- vai no QR Code; aleatório para ninguém adivinhar o endereço de outra mesa
  code text not null unique default left(public.new_secret(), 20),
  unique (store_id, number)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 120),
  price_cents int not null check (price_cents between 1 and 9999999),
  is_drink boolean not null default false,
  photo_path text,
  created_at timestamptz not null default now()
);
create index on public.products (store_id, created_at);

create table public.orders (
  id uuid primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  table_number int not null,
  -- só no pedido online (mesa 0)
  customer text,
  phone text,
  total_cents bigint not null,
  -- andamento: enviado, depois confirmado (cozinha), depois done (a caminho, sai do balcão)
  confirmed boolean not null default false,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.orders (store_id, created_at) where not done;

-- guarda nome e preço do momento: mudar o produto não altera pedido antigo
create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  name text not null,
  price_cents int not null,
  qty int not null
);
create index on public.order_items (order_id);

-- autorização curta para enviar uma foto
create table public.photo_slots (
  path text primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.panel enable row level security;
alter table public.stores enable row level security;
alter table public.tables enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.photo_slots enable row level security;
revoke all on public.panel, public.stores, public.tables, public.products, public.orders,
  public.order_items, public.photo_slots from anon, authenticated;

-- Cliente ---------------------------------------------------------------

create function public.get_menu(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'store', s.name,
    'table', nullif(t.number, 0),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'description', p.description,
        'price_cents', p.price_cents, 'is_drink', p.is_drink, 'photo_path', p.photo_path
      ) order by p.created_at, p.id)
      from public.products p where p.store_id = s.id), '[]'::jsonb))
  from public.tables t join public.stores s on s.id = t.store_id
  where t.code = p_code
$$;

-- p_items: [{"id": "<produto>", "qty": 2}]
-- p_name e p_phone: obrigatórios no pedido online, ignorados na mesa
-- p_total: total que o cliente viu; se não bater com o preço atual, recusa.
create function public.place_order(p_code text, p_order uuid, p_items jsonb, p_total bigint,
  p_name text default null, p_phone text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tables;
  wanted int;
  found_count int;
  total bigint;
begin
  -- trava a mesa: dois envios iguais ao mesmo tempo entram um depois do outro
  select * into t from public.tables where code = p_code for update;
  if not found then raise exception 'table_not_found'; end if;

  -- repetição do mesmo pedido (toque duplo, internet caiu): já está gravado
  if exists (select 1 from public.orders where id = p_order and store_id = t.store_id) then return; end if;

  if p_order is null or p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'invalid_order';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as i(id uuid, qty int)
             where i.id is null or i.qty is null or i.qty not between 1 and 99) then
    raise exception 'invalid_order';
  end if;

  if t.number = 0 then
    p_name := btrim(p_name);
    p_phone := regexp_replace(p_phone, '\D', '', 'g');
    if p_name is null or p_phone is null or char_length(p_name) not between 1 and 40
       or char_length(p_phone) not between 10 and 13 then
      raise exception 'invalid_customer';
    end if;
  else
    p_name := null;
    p_phone := null;
  end if;

  -- freio contra abuso; o link online é um só para todos, por isso aceita mais
  if (select count(*) from public.orders
      where store_id = t.store_id and table_number = t.number and not done) >= (case when t.number = 0 then 100 else 30 end) then
    raise exception 'too_many_orders';
  end if;

  select count(distinct i.id) into wanted from jsonb_to_recordset(p_items) as i(id uuid, qty int);
  if wanted <> jsonb_array_length(p_items) then raise exception 'invalid_order'; end if;

  -- segura os produtos para preço e nome não mudarem durante a gravação
  perform 1 from public.products p
    where p.store_id = t.store_id
      and p.id in (select i.id from jsonb_to_recordset(p_items) as i(id uuid, qty int))
    order by p.id for share;

  select count(*), sum(p.price_cents::bigint * i.qty) into found_count, total
  from jsonb_to_recordset(p_items) as i(id uuid, qty int)
  join public.products p on p.id = i.id and p.store_id = t.store_id;

  if found_count <> wanted or total is distinct from p_total then raise exception 'menu_changed'; end if;

  insert into public.orders (id, store_id, table_number, customer, phone, total_cents)
    values (p_order, t.store_id, t.number, p_name, p_phone, total);
  insert into public.order_items (order_id, name, price_cents, qty)
    select p_order, p.name, p.price_cents, (i.item ->> 'qty')::int
    from jsonb_array_elements(p_items) with ordinality as i(item, pos)
    join public.products p on p.id = (i.item ->> 'id')::uuid
    order by i.pos;
end $$;

-- Andamento dos pedidos deste celular. O número do pedido é aleatório e só quem pediu tem.
create function public.order_status(p_orders uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(id, case when done then 'done' when confirmed then 'kitchen' else 'new' end), '{}'::jsonb)
  from public.orders where id = any (p_orders[1:20])
$$;

-- Nosso painel ------------------------------------------------------------

create function public.check_panel(p_panel text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.panel where key = p_panel) then raise exception 'no_access'; end if;
end $$;

create function public.panel_stores(p_panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_panel(p_panel);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'key', key) order by created_at desc, id)
    from public.stores), '[]'::jsonb);
end $$;

create function public.panel_create(p_panel text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare new_store uuid; new_key text;
begin
  perform public.check_panel(p_panel);
  insert into public.stores (name) values (btrim(p_name)) returning id, key into new_store, new_key;
  insert into public.tables (store_id, number) select new_store, n from generate_series(0, 5) n;
  return new_key;
end $$;

-- Loja ------------------------------------------------------------------

create function public.store_of(p_key text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare s uuid;
begin
  select id into s from public.stores where key = p_key;
  if s is null then raise exception 'no_access'; end if;
  return s;
end $$;

create function public.store_load(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  return jsonb_build_object(
    'name', (select name from public.stores where id = s),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('number', number, 'code', code) order by number)
      from public.tables where store_id = s and number > 0), '[]'::jsonb),
    'online', (select code from public.tables where store_id = s and number = 0),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'description', description,
        'price_cents', price_cents, 'is_drink', is_drink, 'photo_path', photo_path) order by created_at, id)
      from public.products where store_id = s), '[]'::jsonb));
end $$;

create function public.store_orders(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'table_number', o.table_number,
      'confirmed', o.confirmed, 'customer', o.customer, 'phone', o.phone,
      'created_at', o.created_at, 'total_cents', o.total_cents,
      'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty) order by i.id)
        from public.order_items i where i.order_id = o.id)) order by o.created_at, o.id)
    from public.orders o where o.store_id = s and not o.done), '[]'::jsonb);
end $$;

create function public.store_confirm(p_key text, p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  update public.orders set confirmed = true where id = p_order and store_id = s;
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.store_done(p_key text, p_order uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  update public.orders set done = p_done where id = p_order and store_id = s;
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.store_rename(p_key text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  update public.stores set name = btrim(p_name) where id = s;
end $$;

create function public.store_add_table(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  perform 1 from public.stores where id = s for update;
  insert into public.tables (store_id, number)
    select s, coalesce(max(number), 0) + 1 from public.tables where store_id = s;
end $$;

create function public.store_remove_table(p_key text, p_number int) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  delete from public.tables where store_id = s and number = p_number and number > 0;
end $$;

create function public.store_photo_slot(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key); new_path text;
begin
  delete from public.photo_slots where store_id = s and created_at < now() - interval '1 day';
  insert into public.photo_slots (path, store_id)
    values (s || '/' || gen_random_uuid() || '.jpg', s) returning path into new_path;
  return new_path;
end $$;

-- p_id nulo cria; p_photo nulo mantém a foto que já existe
create function public.store_save_product(p_key text, p_id uuid, p_name text, p_description text,
  p_price int, p_drink boolean, p_photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  if p_photo is not null and not exists (select 1 from public.photo_slots where path = p_photo and store_id = s) then
    raise exception 'invalid_photo';
  end if;
  if p_id is null then
    insert into public.products (store_id, name, description, price_cents, is_drink, photo_path)
      values (s, btrim(p_name), btrim(p_description), p_price, p_drink, p_photo);
  else
    update public.products set name = btrim(p_name), description = btrim(p_description), price_cents = p_price,
      is_drink = p_drink, photo_path = coalesce(p_photo, photo_path)
      where id = p_id and store_id = s;
    if not found then raise exception 'not_found'; end if;
  end if;
end $$;

create function public.store_delete_product(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid := public.store_of(p_key);
begin
  delete from public.products where id = p_id and store_id = s;
end $$;

-- Aviso em tempo real -----------------------------------------------------
-- Só um "tem novidade", num canal com o nome secreto da loja. Os dados vêm por store_orders.

create function public.tell_store() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'pedido', 'loja-' || (select key from public.stores where id = new.store_id), false);
  return null;
end $$;
create trigger tell_store after insert or update of done, confirmed on public.orders
  for each row execute function public.tell_store();

-- Fotos -----------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', true, 2097152, array['image/jpeg']);

create function public.photo_allowed(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photo_slots where path = p_path and created_at > now() - interval '10 minutes')
$$;
create policy "foto autorizada" on storage.objects for insert to anon
  with check (bucket_id = 'fotos' and public.photo_allowed(name));

-- Quem pode chamar o quê ----------------------------------------------------

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.get_menu(text), public.place_order(text, uuid, jsonb, bigint, text, text),
  public.order_status(uuid[]), public.store_confirm(text, uuid),
  public.panel_stores(text), public.panel_create(text, text),
  public.store_load(text), public.store_orders(text), public.store_done(text, uuid, boolean),
  public.store_rename(text, text), public.store_add_table(text), public.store_remove_table(text, int),
  public.store_photo_slot(text), public.store_delete_product(text, uuid),
  public.store_save_product(text, uuid, text, text, int, boolean, text), public.photo_allowed(text)
  to anon;

-- O resultado é o final do endereço do nosso painel. Guarde: quem tem, cria lojas.
select '/painel/' || key as endereco_do_nosso_painel from public.panel;
