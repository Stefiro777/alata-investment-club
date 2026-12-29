-- Block H: partner documents become private.
-- Before: the bucket was public (anyone with a file's URL could open it without
-- logging in) and every logged-in user could list the partner_documents table.
-- RUN ONLY AFTER the code that opens documents with signed URLs is deployed:
-- the previous code opens the public URL, which stops working here.
-- No row or file is touched. Rows holding an old public URL keep working: the
-- code takes the path out of it.
--
-- Read: BoD/Management and the Events team (who see Events > Partners).
-- Upload and table writes stay BoD/Management only, as today.

begin;

update storage.buckets set public = false where id = 'partner-documents';

drop policy if exists partner_documents_privileged_select on storage.objects;
drop policy if exists partner_documents_staff_select on storage.objects;
create policy partner_documents_staff_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'partner-documents'
    and (public.is_privileged() or exists (
      select 1 from public.club_members m
      where m.email = auth.email()
        and m.membership_removed_at is null
        and 'events' = any (m.teams)
    ))
  );

drop policy if exists "read partner_documents" on public.partner_documents;
drop policy if exists partner_documents_staff_read on public.partner_documents;
create policy partner_documents_staff_read on public.partner_documents
  for select to authenticated
  using (public.is_privileged() or exists (
    select 1 from public.club_members m
    where m.email = auth.email()
      and m.membership_removed_at is null
      and 'events' = any (m.teams)
  ));

commit;

-- Rollback: update storage.buckets set public = true where id = 'partner-documents';
