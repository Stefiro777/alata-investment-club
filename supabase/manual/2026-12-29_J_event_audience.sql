-- Events reserved to groups. Existing events stay open: the new columns are empty.
alter table public.upcoming_events
  add column if not exists audience text[],
  add column if not exists audience_mode text,
  add column if not exists audience_open_at timestamptz;

alter table public.upcoming_events drop constraint if exists upcoming_events_audience_check;
alter table public.upcoming_events add constraint upcoming_events_audience_check check (
  (audience is null and audience_mode is null and audience_open_at is null)
  or (
    cardinality(audience) > 0
    and audience <@ array['member','engineering','legal','operative','alumni']
    and audience_mode is not null
    and audience_mode in ('exclusive','priority')
    and (audience_mode = 'exclusive' or audience_open_at is not null)
  )
);

-- Same rule as isAudienceRestricted (lib/event-audience.ts).
create or replace function public.event_is_restricted(p_event_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select e.audience is not null
       and (e.audience_mode = 'exclusive' or e.audience_open_at > now())
    from upcoming_events e where e.id = p_event_id
  ), false);
$$;
grant execute on function public.event_is_restricted(uuid) to anon, authenticated;

-- The public key can no longer put anyone on the waitlist of a reserved event:
-- only the site can, after checking the member.
drop policy if exists "Public can join waitlist" on public.event_waitlist;
create policy "Public can join waitlist" on public.event_waitlist
  for insert to anon, authenticated
  with check (
    status = 'waiting' and contacted_at is null
    and char_length(btrim(nome)) between 1 and 100
    and char_length(btrim(cognome)) between 1 and 100
    and char_length(email) <= 254
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and (telefono is null or char_length(telefono) <= 40)
    and public.event_is_sold_out(event_id)
    and not public.event_is_restricted(event_id)
  );
