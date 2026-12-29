create table if not exists public.ff_runs (
 id uuid primary key, owner uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), seq integer not null default 0,
 state jsonb not null, digest text not null default '', points integer
);
create index if not exists ff_runs_owner on public.ff_runs(owner,created_at);
alter table public.ff_runs enable row level security;
revoke all on public.ff_runs from public,anon,authenticated;
grant insert,select,update on public.ff_runs to service_role;

create or replace function public.ff_commit_run(p_id uuid,p_owner uuid,p_old integer,p_seq integer,
 p_digest text,p_state jsonb,p_points integer,p_season text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.ff_purchases_v51 where owner=p_owner and not revoked
    and tier in ('Silver','Gold')) then return false; end if;
 update public.ff_runs set seq=p_seq,digest=p_digest,state=p_state,points=p_points
 where id=p_id and owner=p_owner and seq=p_old and points is null and p_seq between p_old+1 and p_old+48;
 if not found then return false; end if;
 if p_points is not null then
   insert into public.ff_rank_v51(run_id,owner,season_id,nickname,points)
   values(p_id,p_owner,p_season,'CEO '||left(p_owner::text,8),p_points);
 end if;
 return true;
end $$;
revoke execute on function public.ff_commit_run(uuid,uuid,integer,integer,text,jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.ff_commit_run(uuid,uuid,integer,integer,text,jsonb,integer,text) to service_role;
