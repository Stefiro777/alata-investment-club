-- Free month for new members.
alter table public.club_members
  add column if not exists trial_eligible boolean not null default false,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists trial_reminder_sent smallint;

-- Members cannot touch these from their own profile.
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
  then
    raise exception 'club_members: campo non modificabile dal proprio profilo';
  end if;
  return new;
end;
$function$;
