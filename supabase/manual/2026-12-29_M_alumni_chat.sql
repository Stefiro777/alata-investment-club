-- Alumni Chat. Run after the earlier files of 2026-12-29 (I, J, K, L).
-- Every table is read and written only by the server (service role): row level
-- security is on and there are no policies.

create table if not exists public.alumni_chat_profiles (
  member_id uuid primary key references public.club_members(id) on delete cascade,
  visible boolean not null default false,
  meeting_link text,
  company text,
  position text,
  updated_at timestamptz not null default now()
);

create table if not exists public.alumni_chat_availability (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members(id) on delete cascade,
  type text not null check (type in ('weekly','once')),
  day_of_week int check (day_of_week between 0 and 6),
  date date,
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check ((type = 'weekly' and day_of_week is not null) or (type = 'once' and date is not null))
);

create table if not exists public.alumni_chat_bookings (
  id uuid primary key default gen_random_uuid(),
  alumnus_id uuid not null references public.club_members(id) on delete cascade,
  member_id uuid not null references public.club_members(id) on delete cascade,
  starts_at timestamptz not null,
  context text not null,
  meeting_link text not null,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (alumnus_id, starts_at)
);

create table if not exists public.alumni_chat_documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.alumni_chat_bookings(id) on delete cascade,
  path text not null unique,
  name text not null,
  size bigint not null
);

alter table public.alumni_chat_profiles enable row level security;
alter table public.alumni_chat_availability enable row level security;
alter table public.alumni_chat_bookings enable row level security;
alter table public.alumni_chat_documents enable row level security;

-- One booking per slot, two a month per member (month of the call, Rome), 48 hours ahead.
create or replace function public.book_alumni_chat(
  p_alumnus uuid, p_member uuid, p_starts_at timestamptz, p_context text, p_link text)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  v_id uuid;
begin
  -- One booking at a time per member, so two requests cannot both pass the count.
  perform pg_advisory_xact_lock(hashtext(p_member::text));
  if p_starts_at < now() + interval '48 hours' then
    raise exception 'too_soon';
  end if;
  if (select count(*) from alumni_chat_bookings
      where member_id = p_member
        and date_trunc('month', starts_at at time zone 'Europe/Rome')
          = date_trunc('month', p_starts_at at time zone 'Europe/Rome')) >= 2 then
    raise exception 'monthly_limit';
  end if;
  begin
    insert into alumni_chat_bookings (alumnus_id, member_id, starts_at, context, meeting_link)
    values (p_alumnus, p_member, p_starts_at, p_context, p_link)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'slot_taken';
  end;
  return v_id;
end;
$function$;
revoke all on function public.book_alumni_chat(uuid, uuid, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.book_alumni_chat(uuid, uuid, timestamptz, text, text) to service_role;

-- Private bucket for the documents attached to a booking (10 MB each).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('alumni-chat', 'alumni-chat', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png'])
on conflict (id) do nothing;
