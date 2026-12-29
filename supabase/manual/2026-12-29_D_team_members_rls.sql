-- Block D: only BoD/Management write team_members (the people shown on /team).
-- Before: any logged-in user could insert, update and delete every row.
-- Safe to run at any time: no code change needed, no row is touched.
-- "Public read team_members" is left as it is, so /team keeps working.

begin;

drop policy if exists "Authenticated insert team_members" on public.team_members;
drop policy if exists "Authenticated update team_members" on public.team_members;
drop policy if exists "Authenticated delete team_members" on public.team_members;

drop policy if exists team_members_privileged_all on public.team_members;
create policy team_members_privileged_all on public.team_members
  for all to authenticated
  using (public.is_privileged()) with check (public.is_privileged());

-- Table grants: visitors only read; TRUNCATE is not covered by RLS, so no API role keeps it.
revoke insert, update, delete, truncate, references, trigger on public.team_members from anon;
revoke truncate, references, trigger on public.team_members from authenticated;

commit;

-- Check (read only). Expected: "Public read team_members" (SELECT) and
-- team_members_privileged_all (ALL), nothing else.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'team_members'
order by policyname;
