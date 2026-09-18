-- FactoryFactor — esquema do Bolt Database (Postgres/Supabase)
--
-- Ordem de leitura: perfis e assinatura, saves, catálogo, temporada, mercado.
--
-- DUAS REGRAS QUE NÃO PODEM SAIR DAQUI:
--
--  1. O CASAMENTO DE ORDENS ACONTECE NO BANCO, dentro de uma transação com
--     bloqueio de linha. Se ficar no cliente, dois jogadores compram o mesmo
--     lote ao mesmo tempo.
--  2. A TRAVA PREMIUM É VERIFICADA NO SERVIDOR. `place_order` confere plano e
--     dia de jogo lendo o save do próprio usuário. Trava só na interface é
--     sugestão, não trava.
--
-- Não testado contra um banco real — revisar antes de aplicar em produção.

-- ============================================================ perfis

create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default '',
  company_name  text unique,
  plan          text not null default 'gratuito' check (plan in ('gratuito','assinante')),
  plan_until    timestamptz,
  created_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "perfil proprio: ler"   on public.profiles for select using (auth.uid() = id);
create policy "perfil proprio: criar" on public.profiles for insert with check (auth.uid() = id);
create policy "perfil proprio: mudar" on public.profiles for update using (auth.uid() = id);
-- O nome da empresa aparece no livro de ofertas para todos.
create policy "empresa: leitura publica" on public.profiles for select
  to authenticated using (company_name is not null);

-- Cria o perfil junto com o usuário.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

/** Assinante com prazo em dia. Fonte única da verdade sobre o plano. */
create or replace function public.is_subscriber(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.plan = 'assinante'
      and (p.plan_until is null or p.plan_until > now())
  );
$$;

-- ============================================================ saves

create table if not exists public.saves (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  version   integer not null,
  state     jsonb   not null,
  saved_at  timestamptz not null default now()
);

alter table public.saves enable row level security;
create policy "save proprio" on public.saves for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

/** Dia de jogo do usuário, lido do save. Base da trava de fase no servidor. */
create or replace function public.game_day(uid uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(floor((s.state->>'hour')::numeric / 24)::int + 1, 1)
  from public.saves s where s.user_id = uid;
$$;

-- ============================================================ catálogo
-- Hoje o catálogo vive em src/game/content.ts e blueprints.ts. Ele sobe para cá
-- para que servidor e cliente cotem os mesmos preços e para dar produto novo
-- sem publicar versão do app.

create table if not exists public.catalog_items (
  item_id      text primary key,
  name         text not null,
  category     text not null check (category in ('insumo','componente','suprimento')),
  unit         text not null,
  unit_cost    numeric(12,2) not null,
  volume       numeric(8,3) not null default 1,
  lead_days    integer not null default 1,
  tier         integer not null default 0,   -- 0 bruto (só NPC vende) … 2 componente
  tradable     boolean not null default true,
  description  text not null default ''
);

create table if not exists public.catalog_equipment (
  model_id     text primary key,
  name         text not null,
  family       text not null,                -- manual | usinagem | automatizado | …
  price        numeric(12,2) not null,
  capacity     numeric(8,2) not null,        -- peças/hora
  base_quality integer not null,
  wear_per_hour numeric(6,3) not null,
  maintenance_cost numeric(12,2) not null,
  power_draw   numeric(8,2) not null,
  operators    integer not null default 1,
  tool_slots   integer not null default 2,
  description  text not null default ''
);

create table if not exists public.catalog_products (
  product_id       text primary key,
  sku              text not null,
  name             text not null,
  reference_price  numeric(12,2) not null,
  base_demand      numeric(8,2) not null,
  machine_load     numeric(6,2) not null default 1,
  requires_family  text,                     -- família de máquina exigida
  bom              jsonb not null,           -- [{item_id, qty}]
  unlock_rule      jsonb,                    -- pesquisa/catálogo: condições
  description      text not null default ''
);

-- Catálogo é público para leitura e só o serviço escreve.
alter table public.catalog_items     enable row level security;
alter table public.catalog_equipment enable row level security;
alter table public.catalog_products  enable row level security;
create policy "catalogo publico" on public.catalog_items     for select using (true);
create policy "catalogo publico" on public.catalog_equipment for select using (true);
create policy "catalogo publico" on public.catalog_products  for select using (true);

-- ============================================================ temporada

create table if not exists public.seasons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  opens_day   integer not null default 90,   -- dia de jogo que libera o mercado
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.seasons enable row level security;
create policy "temporada publica" on public.seasons for select using (true);

-- ============================================================ mercado

create table if not exists public.market_orders (
  id          uuid primary key default gen_random_uuid(),
  season_id   uuid not null references public.seasons(id) on delete cascade,
  symbol      text not null,                 -- 'bem:sup-100' | 'item:aco-1020'
  side        text not null check (side in ('compra','venda')),
  player_id   uuid not null references auth.users(id) on delete cascade,
  company     text not null,
  price       numeric(12,2) not null check (price > 0),
  qty         integer not null check (qty > 0),
  filled      integer not null default 0,
  status      text not null default 'aberta'
              check (status in ('aberta','parcial','executada','cancelada','expirada')),
  meta        jsonb,                         -- {quality}
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);

-- Índice que serve o casamento: melhor preço primeiro, mais antigo desempata.
create index if not exists market_orders_book_idx
  on public.market_orders (season_id, symbol, side, price, created_at)
  where status in ('aberta','parcial');

create table if not exists public.market_trades (
  id            uuid primary key default gen_random_uuid(),
  season_id     uuid not null references public.seasons(id) on delete cascade,
  symbol        text not null,
  price         numeric(12,2) not null,
  qty           integer not null,
  buyer_id      uuid not null,
  seller_id     uuid not null,
  buy_order_id  uuid not null,
  sell_order_id uuid not null,
  meta          jsonb,
  at            timestamptz not null default now()
);
create index if not exists market_trades_recent_idx
  on public.market_trades (season_id, symbol, at desc);

create table if not exists public.market_listings (
  id           uuid primary key default gen_random_uuid(),
  season_id    uuid not null references public.seasons(id) on delete cascade,
  kind         text not null check (kind in ('equipamento','ferramenta')),
  model_id     text not null,
  seller_id    uuid not null references auth.users(id) on delete cascade,
  seller_company text not null,
  price        numeric(12,2) not null check (price > 0),
  condition    numeric(5,2) not null,
  hours_run    numeric(10,2) not null default 0,
  status       text not null default 'anunciado'
               check (status in ('anunciado','vendido','retirado')),
  buyer_id     uuid,
  created_at   timestamptz not null default now()
);

alter table public.market_orders   enable row level security;
alter table public.market_trades   enable row level security;
alter table public.market_listings enable row level security;

-- O livro é público para quem está logado; escrever, só pelas funções.
create policy "livro publico"      on public.market_orders   for select to authenticated using (true);
create policy "negocios publicos"  on public.market_trades   for select to authenticated using (true);
create policy "anuncios publicos"  on public.market_listings for select to authenticated using (true);

-- ============================================================ porteiro

/**
 * Uma única porta para a trava premium. Levanta exceção com mensagem pronta
 * para a interface mostrar.
 */
create or replace function public.assert_can_trade(uid uuid, season uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare d integer; abre integer;
begin
  select opens_day into abre from public.seasons where id = season;
  select public.game_day(uid) into d;

  if d is null then
    raise exception 'Sem partida salva: jogue antes de negociar.';
  end if;
  if d < coalesce(abre, 90) then
    raise exception 'O mercado entre jogadores abre no dia %. Você está no dia %.', abre, d;
  end if;
  if not public.is_subscriber(uid) then
    raise exception 'O mercado entre jogadores faz parte da assinatura.';
  end if;
end; $$;

-- ============================================================ casamento

/**
 * Insere uma ordem e casa o que der, por prioridade preço-tempo, executando
 * pelo preço de quem já estava no livro.
 *
 * O `for update skip locked` é o que impede dois compradores de levarem o mesmo
 * lote: cada linha casada fica travada até o fim da transação.
 */
create or replace function public.place_order(
  p_season uuid, p_symbol text, p_side text,
  p_price numeric, p_qty integer, p_ttl_minutes integer default 30,
  p_meta jsonb default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid      uuid := auth.uid();
  v_company  text;
  v_order    public.market_orders;
  v_op       public.market_orders;
  v_qty      integer;
  v_trades   jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'Entre na sua conta para negociar.'; end if;
  perform public.assert_can_trade(v_uid, p_season);

  select coalesce(company_name, display_name) into v_company from public.profiles where id = v_uid;

  insert into public.market_orders
    (season_id, symbol, side, player_id, company, price, qty, meta, expires_at)
  values
    (p_season, p_symbol, p_side, v_uid, v_company, p_price, p_qty, p_meta,
     now() + make_interval(mins => greatest(1, least(240, p_ttl_minutes))))
  returning * into v_order;

  -- Expira o que venceu antes de casar.
  update public.market_orders set status = 'expirada'
   where season_id = p_season and symbol = p_symbol
     and status in ('aberta','parcial') and expires_at <= now();

  loop
    exit when v_order.qty - v_order.filled <= 0;

    select * into v_op from public.market_orders o
     where o.season_id = p_season and o.symbol = p_symbol
       and o.status in ('aberta','parcial')
       and o.player_id <> v_uid                       -- nunca casa consigo mesmo
       and o.side = case when p_side = 'compra' then 'venda' else 'compra' end
       and case when p_side = 'compra' then o.price <= v_order.price
                else o.price >= v_order.price end
     order by case when p_side = 'compra' then o.price end asc,
              case when p_side = 'venda'  then o.price end desc,
              o.created_at asc
     limit 1
     for update skip locked;

    exit when not found;

    v_qty := least(v_order.qty - v_order.filled, v_op.qty - v_op.filled);
    exit when v_qty <= 0;

    update public.market_orders
       set filled = filled + v_qty,
           status = case when filled + v_qty >= qty then 'executada' else 'parcial' end
     where id = v_op.id;

    update public.market_orders
       set filled = filled + v_qty,
           status = case when filled + v_qty >= qty then 'executada' else 'parcial' end
     where id = v_order.id
     returning * into v_order;

    insert into public.market_trades
      (season_id, symbol, price, qty, buyer_id, seller_id, buy_order_id, sell_order_id, meta)
    values
      (p_season, p_symbol, v_op.price, v_qty,
       case when p_side = 'compra' then v_uid else v_op.player_id end,
       case when p_side = 'compra' then v_op.player_id else v_uid end,
       case when p_side = 'compra' then v_order.id else v_op.id end,
       case when p_side = 'compra' then v_op.id else v_order.id end,
       -- A qualidade viaja com o lote vendido, não com a intenção de compra.
       case when p_side = 'venda' then p_meta else v_op.meta end);

    v_trades := v_trades || to_jsonb(
      (select t from public.market_trades t
        where t.season_id = p_season order by t.at desc limit 1));
  end loop;

  return jsonb_build_object('order', to_jsonb(v_order), 'trades', v_trades);
end; $$;

create or replace function public.cancel_order(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_order public.market_orders;
begin
  update public.market_orders set status = 'cancelada'
   where id = p_order and player_id = auth.uid() and status in ('aberta','parcial')
  returning * into v_order;
  if not found then raise exception 'Ordem não encontrada ou já encerrada.'; end if;
  return to_jsonb(v_order);
end; $$;

create or replace function public.buy_listing(p_listing uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_l public.market_listings;
begin
  if v_uid is null then raise exception 'Entre na sua conta para comprar.'; end if;

  select * into v_l from public.market_listings
   where id = p_listing for update;
  if not found then raise exception 'Anúncio não encontrado.'; end if;

  perform public.assert_can_trade(v_uid, v_l.season_id);
  if v_l.status <> 'anunciado' then raise exception 'Este anúncio já foi encerrado.'; end if;
  if v_l.seller_id = v_uid then raise exception 'Você não pode comprar o próprio anúncio.'; end if;

  update public.market_listings set status = 'vendido', buyer_id = v_uid
   where id = p_listing returning * into v_l;
  return to_jsonb(v_l);
end; $$;

-- ============================================================ NPC
-- Fornecedor e consumidor institucionais. São a origem da matéria-prima e o
-- destino do produto acabado: sem eles a economia fechada entre jogadores não
-- tem fonte nem ralo. Cotam pior que gente de verdade, de propósito.

create table if not exists public.npc_agents (
  id          text primary key,              -- 'fornecedor' | 'consumidor'
  user_id     uuid not null,                 -- usuário de serviço, sem login
  company     text not null,
  role        text not null check (role in ('fornecedor','consumidor'))
);

/**
 * Recota os NPCs. Chame a cada ~6 s pelo pg_cron ou por uma Edge Function
 * agendada. A pressão vem do volume negociado na última janela: comprar muito
 * encarece o insumo, despejar produto derruba o que o consumidor paga.
 */
create or replace function public.refresh_npc_quotes(p_season uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_press numeric; v_price numeric;
begin
  -- Retira as cotações anteriores dos NPCs.
  update public.market_orders o set status = 'cancelada'
    from public.npc_agents a
   where o.player_id = a.user_id and o.season_id = p_season
     and o.status in ('aberta','parcial');

  -- Insumos: o fornecedor vende acima do custo de tabela.
  for r in select * from public.catalog_items where tradable loop
    select coalesce(sum(case when t.buyer_id in (select user_id from public.npc_agents)
                             then -t.qty else t.qty end), 0) / 400.0
      into v_press
      from public.market_trades t
     where t.season_id = p_season and t.symbol = 'item:'||r.item_id
       and t.at > now() - interval '2 minutes';
    v_press := greatest(-1, least(1, coalesce(v_press, 0)));
    v_price := r.unit_cost * (1.06 + v_press * 0.45);

    insert into public.market_orders
      (season_id, symbol, side, player_id, company, price, qty, expires_at)
    select p_season, 'item:'||r.item_id, 'venda', a.user_id, a.company,
           round(v_price * 100) / 100, 400, now() + interval '20 seconds'
      from public.npc_agents a where a.role = 'fornecedor';
  end loop;

  -- Produto acabado: o consumidor compra abaixo do preço de referência.
  for r in select * from public.catalog_products loop
    insert into public.market_orders
      (season_id, symbol, side, player_id, company, price, qty, expires_at)
    select p_season, 'bem:'||r.product_id, 'compra', a.user_id, a.company,
           round(r.reference_price * 0.90 * 100) / 100,
           greatest(10, round(r.base_demand * 1.4 / 3)), now() + interval '20 seconds'
      from public.npc_agents a where a.role = 'consumidor';
  end loop;
end; $$;
