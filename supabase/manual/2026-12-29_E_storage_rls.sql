-- Block E: close the open write policies on the storage buckets
-- team-photos, partners, resources, alumni-logos, venue-photos, partner-documents.
-- Before: any logged-in user could upload to all six, and replace or delete files
-- (partner-documents: read, upload, delete).
-- No code change needed and no file or row is touched.
-- Server routes use the service role, which ignores these policies.
--
-- What stays, only for the uploads the browser makes itself:
--   team-photos        INSERT  BoD/Management          (/admin/people, /admin/team)
--   alumni-logos       INSERT  BoD/Management          (/admin/people)
--   resources          INSERT  BoD/Management, Career  (/admin/dashboard, /dashboard/career/resources)
--   partner-documents  INSERT, SELECT  BoD/Management  (/admin/partners, Events team > Partners)
--   partners           none    (written by /api/admin/upload-partner-logo)
--   venue-photos       none    (written by /api/venues, /api/admin, /api/featured-gallery)
-- Nobody updates or deletes these files from the browser, so no UPDATE/DELETE policy.
--
-- The "Public read ..." policies are left as they are.

begin;

-- team-photos
drop policy if exists "Authenticated upload team-photos" on storage.objects;
drop policy if exists "Authenticated update team-photos" on storage.objects;
drop policy if exists "Authenticated delete team-photos" on storage.objects;
drop policy if exists team_photos_privileged_insert on storage.objects;
create policy team_photos_privileged_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'team-photos' and public.is_privileged());

-- alumni-logos
drop policy if exists "Authenticated upload alumni-logos" on storage.objects;
drop policy if exists "Authenticated update alumni-logos" on storage.objects;
drop policy if exists "Authenticated delete alumni-logos" on storage.objects;
drop policy if exists alumni_logos_privileged_insert on storage.objects;
create policy alumni_logos_privileged_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'alumni-logos' and public.is_privileged());

-- resources: same people as the policy "career and board manage resources" on the table
drop policy if exists "Authenticated upload resources" on storage.objects;
drop policy if exists "Authenticated update resources" on storage.objects;
drop policy if exists "Authenticated delete resources" on storage.objects;
drop policy if exists resources_career_insert on storage.objects;
create policy resources_career_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'resources'
    and exists (
      select 1 from public.club_members m
      where m.email = auth.email()
        and m.membership_removed_at is null
        and (m.role in ('bod', 'director') or 'career' = any (m.teams))
    )
  );

-- partners: server only
drop policy if exists "Authenticated upload partners storage" on storage.objects;
drop policy if exists "Authenticated update partners storage" on storage.objects;
drop policy if exists "Authenticated delete partners storage" on storage.objects;

-- venue-photos: server only
drop policy if exists "venue photos insert" on storage.objects;
drop policy if exists "venue photos update" on storage.objects;
drop policy if exists "venue photos delete" on storage.objects;
drop policy if exists "venue photos select" on storage.objects;

-- partner-documents: same people as the write policy on the partner_documents table
drop policy if exists "upload partner documents" on storage.objects;
drop policy if exists "read partner documents" on storage.objects;
drop policy if exists "delete partner documents" on storage.objects;
drop policy if exists partner_documents_privileged_insert on storage.objects;
create policy partner_documents_privileged_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'partner-documents' and public.is_privileged());
drop policy if exists partner_documents_privileged_select on storage.objects;
create policy partner_documents_privileged_select on storage.objects
  for select to authenticated
  using (bucket_id = 'partner-documents' and public.is_privileged());

commit;

-- NOT COVERED HERE: the partner-documents bucket is PUBLIC, so anyone who has a
-- file's URL can open it without logging in; policies do not apply to public URLs.
-- Making it private breaks the links saved in partner_documents.file_url until
-- PartnersSection opens documents through signed URLs. Change the code first.

-- Check (read only). Expected for the six buckets: the five new *_insert/*_select
-- policies above, plus the "Public read ..." policies of team-photos,
-- alumni-logos, partners and resources. Nothing else.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and concat(qual, with_check) ~ '''(team-photos|partners|resources|alumni-logos|venue-photos|partner-documents)'''
order by policyname;
