create table if not exists public.ff_purchases_v51 (
 payment text primary key,
 owner uuid not null references auth.users(id),
 tier text not null check(tier in ('Bronze','Silver','Gold')),
 paid_at timestamptz not null default now(),
 revoked boolean not null default false
);
create table if not exists public.ff_rank_v51 (
 run_id uuid primary key,
 owner uuid not null references auth.users(id),
 season_id text not null,
 nickname text not null check(char_length(nickname) between 1 and 32),
 points integer not null,
 finished_at timestamptz not null default now()
);
alter table public.ff_purchases_v51 enable row level security;
alter table public.ff_rank_v51 enable row level security;
revoke all on public.ff_purchases_v51,public.ff_rank_v51 from public,anon,authenticated;
grant select,insert,update on public.ff_purchases_v51,public.ff_rank_v51 to service_role;
create or replace function public.ff_license_v51() returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select tier from public.ff_purchases_v51 where owner=auth.uid() and not revoked
 order by case tier when 'Gold' then 3 when 'Silver' then 2 else 1 end desc limit 1),'Grátis')
$$;
create or replace function public.ff_board_v51(season text)
returns table("position" bigint,nickname text,points integer)
language sql stable security definer set search_path='' as $$
 with winners as (
 select distinct on (r.owner) r.owner,r.nickname,r.points from public.ff_rank_v51 r
 where public.ff_license_v51() in ('Silver','Gold') and r.season_id=season
 and exists(select 1 from public.ff_purchases_v51 p where p.owner=r.owner and not p.revoked and p.tier in ('Silver','Gold'))
 order by r.owner,r.points desc,r.finished_at
 )
 select rank() over(order by w.points desc),w.nickname,w.points from winners w
 order by w.points desc,w.nickname,w.owner limit 100
$$;
revoke execute on function public.ff_license_v51(), public.ff_board_v51(text) from public,anon;
grant execute on function public.ff_license_v51(), public.ff_board_v51(text) to authenticated;
