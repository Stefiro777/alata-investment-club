-- Block B: applications waiting list (join-us). Run before deploying the code that uses it.

begin;
create table public.application_waitlist (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 150),
  email text not null unique check (email = lower(email) and char_length(email) <= 254),
  consent_at timestamptz not null default now(),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.application_openings (
  id uuid primary key default gen_random_uuid(),
  opened_at timestamptz not null default now(),
  intake_label text
);

create table public.application_waitlist_sends (
  opening_id uuid not null references public.application_openings(id) on delete cascade,
  waitlist_id uuid not null references public.application_waitlist(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','sending','sent','failed','unknown')),
  batch_key uuid,
  claimed_at timestamptz,
  sent_at timestamptz,
  error text,
  primary key (opening_id, waitlist_id)
);

create table public.signup_rate_limit (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index on public.signup_rate_limit (ip_hash, created_at);

alter table public.application_waitlist enable row level security;
alter table public.application_openings enable row level security;
alter table public.application_waitlist_sends enable row level security;
alter table public.signup_rate_limit enable row level security;

-- Lettura solo BoD/Management; scrive solo il server (service role).
create policy waitlist_privileged_select on public.application_waitlist
  for select to authenticated using (public.is_privileged());
create policy openings_privileged_select on public.application_openings
  for select to authenticated using (public.is_privileged());
create policy sends_privileged_select on public.application_waitlist_sends
  for select to authenticated using (public.is_privileged());

-- Prenota un lotto: due esecuzioni insieme non prendono le stesse righe.
create or replace function public.claim_waitlist_sends(p_opening uuid, p_limit int)
returns setof public.application_waitlist_sends
language sql security definer set search_path = public as $$
  with picked as (
    select s.opening_id, s.waitlist_id
    from application_waitlist_sends s
    where s.opening_id = p_opening and s.status = 'pending'
    limit least(p_limit, 100)
    for update of s skip locked
  ), key as (select gen_random_uuid() as k)
  update application_waitlist_sends s
     set status = 'sending', claimed_at = now(), batch_key = key.k
    from picked, key
   where s.opening_id = picked.opening_id and s.waitlist_id = picked.waitlist_id
  returning s.*;
$$;
revoke execute on function public.claim_waitlist_sends(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_waitlist_sends(uuid, int) to service_role;
commit;
