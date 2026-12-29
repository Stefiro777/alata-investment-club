-- Confirmation of Membership. Run after the free month SQL (…_K_free_month.sql).
alter table public.club_members add column if not exists joined_on date;

create table if not exists public.confirmation_downloads (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members(id) on delete cascade,
  full_name text not null,
  kind text not null check (kind in ('study','work')),
  programme text not null,
  institution text not null,
  city text,
  issued_at timestamptz not null default now()
);
alter table public.confirmation_downloads enable row level security;
drop policy if exists "board reads confirmation downloads" on public.confirmation_downloads;
create policy "board reads confirmation downloads" on public.confirmation_downloads
  for select to authenticated using (public.is_privileged());

-- Members cannot change their own joining date.
create or replace function public.club_members_guard_self_update()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  -- Service role (no email in the JWT) and privileged users always pass.
  if auth.email() is null or public.is_privileged() then
    return new;
  end if;
  if new.role                      is distinct from old.role
     or new.teams                  is distinct from old.teams
     or new.email                  is distinct from old.email
     or new.member_id              is distinct from old.member_id
     or new.membership_expires_at  is distinct from old.membership_expires_at
     or new.full_name              is distinct from old.full_name
     or new.lab_subdivision        is distinct from old.lab_subdivision
     or new.user_id                is distinct from old.user_id
     or new.membership_removed_at  is distinct from old.membership_removed_at
     or new.membership_removed_by  is distinct from old.membership_removed_by
     or new.membership_reminder_sent_for is distinct from old.membership_reminder_sent_for
     or new.trial_eligible         is distinct from old.trial_eligible
     or new.trial_ends_at          is distinct from old.trial_ends_at
     or new.trial_reminder_sent    is distinct from old.trial_reminder_sent
     or new.joined_on              is distinct from old.joined_on
  then
    raise exception 'club_members: campo non modificabile dal proprio profilo';
  end if;
  return new;
end;
$function$;
