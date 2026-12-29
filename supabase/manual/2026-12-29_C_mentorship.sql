-- Block C: private Mentorship section. Run before deploying the code that uses it.

begin;
create table public.mentorship_mentors (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role_title text,
  company text,
  linkedin_url text,
  photo_path text,
  active boolean not null default true,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.mentorship_applications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members(id) on delete cascade,
  goal text not null check (char_length(goal) between 1 and 2000),
  interest_area text not null check (char_length(interest_area) between 1 and 200),
  target_role text not null check (char_length(target_role) between 1 and 200),
  is_operative boolean not null,
  fee_cents int not null check (fee_cents >= 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  payment_status text not null default 'not_required'
    check (payment_status in ('not_required','due','paid')),
  reviewed_by uuid references public.club_members(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index mentorship_one_pending
  on public.mentorship_applications (member_id) where status = 'pending';

create table public.mentorship_settings (
  id boolean primary key default true check (id),
  price_cents int not null default 80000 check (price_cents >= 0)
);
insert into public.mentorship_settings default values;

-- RLS senza policy per i soci: passa tutto dal server, che verifica la quota attiva.
alter table public.mentorship_mentors enable row level security;
alter table public.mentorship_applications enable row level security;
alter table public.mentorship_settings enable row level security;

create policy mentorship_mentors_privileged on public.mentorship_mentors
  for all to authenticated using (public.is_privileged()) with check (public.is_privileged());
create policy mentorship_applications_privileged on public.mentorship_applications
  for all to authenticated using (public.is_privileged()) with check (public.is_privileged());
create policy mentorship_settings_privileged on public.mentorship_settings
  for all to authenticated using (public.is_privileged()) with check (public.is_privileged());

insert into storage.buckets (id, name, public)
values ('mentorship-photos', 'mentorship-photos', false)
on conflict (id) do nothing;
commit;
