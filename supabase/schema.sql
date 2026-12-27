-- FactoryFactor · base local para implantação futura. Não concede licenças.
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
