-- Block F: only the Events team and BoD/Management write partners (shown on /partners).
-- Before: any logged-in user could insert and update every row.
-- No code change needed and no row is touched.
--
-- What stays:
--   "Public read partners"            SELECT, everyone
--   "Only admins can manage partners" ALL, BoD/Management (delete stays theirs only, as today)
-- What changes: insert and update go from "anyone logged in" to the Events team,
-- the same rule as the page (requireTeamAccess('events')): Events > Partners
-- writes from the browser. BoD/Management are covered by the policy above.

begin;

drop policy if exists "Authenticated users can insert partners" on public.partners;
drop policy if exists "Authenticated users can update partners" on public.partners;

drop policy if exists partners_events_insert on public.partners;
create policy partners_events_insert on public.partners
  for insert to authenticated
  with check (exists (
    select 1 from public.club_members m
    where m.email = auth.email()
      and m.membership_removed_at is null
      and 'events' = any (m.teams)
  ));

drop policy if exists partners_events_update on public.partners;
create policy partners_events_update on public.partners
  for update to authenticated
  using (exists (
    select 1 from public.club_members m
    where m.email = auth.email()
      and m.membership_removed_at is null
      and 'events' = any (m.teams)
  ))
  with check (exists (
    select 1 from public.club_members m
    where m.email = auth.email()
      and m.membership_removed_at is null
      and 'events' = any (m.teams)
  ));

-- Table grants: visitors only read; TRUNCATE is not covered by RLS, so no API role keeps it.
revoke insert, update, delete, truncate, references, trigger on public.partners from anon;
revoke truncate, references, trigger on public.partners from authenticated;

commit;
