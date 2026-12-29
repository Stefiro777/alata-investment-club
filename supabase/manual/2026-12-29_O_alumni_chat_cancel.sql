-- Alumni Chat: booked calls can be cancelled. Run after …_N_alumni_chat_window.sql.
-- A cancelled call keeps its row (the Board sees it) and frees both the slot and
-- the member's booking of the month. Safe to run before the code is deployed.
alter table public.alumni_chat_bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.club_members(id) on delete set null;

-- The two "only one" rules now count live calls only.
alter table public.alumni_chat_bookings drop constraint if exists alumni_chat_bookings_alumnus_id_starts_at_key;
create unique index if not exists alumni_chat_bookings_live_slot
  on public.alumni_chat_bookings (alumnus_id, starts_at) where cancelled_at is null;
drop index if exists public.alumni_chat_bookings_one_a_month;
create unique index alumni_chat_bookings_one_a_month
  on public.alumni_chat_bookings (member_id, (date_trunc('month', starts_at at time zone 'Europe/Rome')))
  where cancelled_at is null;

create or replace function public.book_alumni_chat(
  p_alumnus uuid, p_member uuid, p_starts_at timestamptz, p_context text, p_link text)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  v_id uuid;
  v_now timestamp := now() at time zone 'Europe/Rome';
  v_call timestamp := p_starts_at at time zone 'Europe/Rome';
begin
  -- One booking at a time per member, so two requests cannot both pass the count.
  perform pg_advisory_xact_lock(hashtext(p_member::text));
  if extract(day from v_now) > 2 then
    raise exception 'closed';
  end if;
  if date_trunc('month', v_call) <> date_trunc('month', v_now) then
    raise exception 'wrong_month';
  end if;
  -- Slots start on the hour, so one-hour calls cannot overlap.
  if v_call <> date_trunc('hour', v_call) then
    raise exception 'slot_taken';
  end if;
  if p_starts_at < now() + interval '48 hours' then
    raise exception 'too_soon';
  end if;
  if exists (select 1 from alumni_chat_bookings
             where member_id = p_member and cancelled_at is null
               and date_trunc('month', starts_at at time zone 'Europe/Rome') = date_trunc('month', v_call)) then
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
