-- Alumni Chat, new booking rules. Run after …_M_alumni_chat.sql.
-- Bookings on days 1 and 2 of the month (Europe/Rome), for one-hour calls in that
-- month, 48 hours ahead, one per member.

-- A hard guarantee next to the one on the slot: one call per member per month.
create unique index if not exists alumni_chat_bookings_one_a_month
  on public.alumni_chat_bookings (member_id, (date_trunc('month', starts_at at time zone 'Europe/Rome')));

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
             where member_id = p_member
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
