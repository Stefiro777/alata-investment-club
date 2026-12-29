-- Block A: only BoD/Management write reviews; applications are read and written by the server only.
-- Safe to run at any time, also before the code is deployed.

begin;
drop policy if exists "Admin full access reviews" on public.reviews;
create policy reviews_privileged_all on public.reviews
  for all to authenticated
  using (public.is_privileged()) with check (public.is_privileged());

drop policy if exists "Authenticated can read applications" on public.applications;
drop policy if exists "Public can insert applications" on public.applications;
commit;
