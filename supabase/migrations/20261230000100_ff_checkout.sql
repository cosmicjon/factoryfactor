-- One pending Checkout session per owner, including concurrent requests across sites.
create table if not exists public.ff_checkout_slots (
 owner uuid primary key references auth.users(id) on delete cascade,
 slot uuid not null default gen_random_uuid(), tier text not null, origin text not null,
 expires bigint not null
);
create table if not exists public.ff_revocations (
 payment text primary key, received_at timestamptz not null default now()
);
alter table public.ff_checkout_slots enable row level security;
alter table public.ff_revocations enable row level security;
revoke all on public.ff_checkout_slots, public.ff_revocations from public, anon, authenticated;
grant select,insert,update,delete on public.ff_checkout_slots, public.ff_revocations to service_role;
create or replace function public.ff_checkout_slot(p_owner uuid,p_tier text,p_origin text)
returns table(slot_id uuid,until_epoch bigint)
language plpgsql security invoker set search_path='' as $$
declare epoch_now bigint := floor(extract(epoch from now()));
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 if exists(select 1 from public.ff_purchases_v51 where owner=p_owner and not revoked) then return; end if;
 delete from public.ff_checkout_slots where owner=p_owner and expires+60<=epoch_now;
 insert into public.ff_checkout_slots(owner,tier,origin,expires) values(p_owner,p_tier,p_origin,epoch_now+2100)
 on conflict(owner) do nothing;
 return query select slot,expires from public.ff_checkout_slots where owner=p_owner and tier=p_tier and origin=p_origin and expires>epoch_now;
end $$;

-- A refund or dispute arriving before the payment notification must still win.
create or replace function public.ff_record_payment(p_payment text,p_owner uuid,p_tier text,p_revoke boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_payment,1));
 if p_revoke then
   insert into public.ff_revocations(payment) values(p_payment) on conflict do nothing;
   update public.ff_purchases_v51 set revoked=true where payment=p_payment;
 else
   perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
   if exists(select 1 from public.ff_revocations where payment=p_payment) then return; end if;
   insert into public.ff_purchases_v51(payment,owner,tier) values(p_payment,p_owner,p_tier) on conflict(payment) do nothing;
 end if;
end $$;
revoke execute on function public.ff_checkout_slot(uuid,text,text),public.ff_record_payment(text,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.ff_checkout_slot(uuid,text,text),public.ff_record_payment(text,uuid,text,boolean) to service_role;
