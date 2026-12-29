-- Block I: the admin archive becomes private.
-- Before: anyone with a file's URL could open it without logging in.
-- RUN ONLY AFTER the code that signs old public URLs is deployed: the previous
-- code opens those URLs directly, which stops working here.
-- No row or file is touched. The bucket has no storage policies: uploads and
-- signed URLs go through the server routes, for BoD/Management only.

update storage.buckets set public = false where id = 'admin-archive';

-- Rollback: update storage.buckets set public = true where id = 'admin-archive';
