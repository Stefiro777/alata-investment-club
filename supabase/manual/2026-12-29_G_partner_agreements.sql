-- Block G: the agreement fields of partners are read by the server only.
-- Before: agreement_start/end/value/description, last_contact_at and next_step
-- were readable by anyone with the site's public key, without logging in.
-- RUN ONLY AFTER the code that names its columns on /partners is deployed:
-- the previous code does select('*') and would show no partners.
-- No row is touched. The Board panel reads these fields with the service role.
--
-- A column added to partners later is not readable by the browser until it is
-- granted here too.

begin;

revoke select on public.partners from anon, authenticated;

grant select (id, name, logo_url, website_url, description, description_long, type, order_index, created_at, is_hidden)
  on public.partners to anon;

-- click_count: shown in the partner editor (/admin/partners, Events > Partners).
grant select (id, name, logo_url, website_url, description, description_long, type, order_index, created_at, is_hidden, click_count)
  on public.partners to authenticated;

commit;
