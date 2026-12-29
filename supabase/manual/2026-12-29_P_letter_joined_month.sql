-- Confirmation of Membership: the member now types when they joined. The log keeps
-- that month and, next to it, the date on the account (if the Board set one).
-- Run before the code is deployed; the previous code keeps working.
alter table public.confirmation_downloads
  add column if not exists joined_month date,
  add column if not exists account_joined_on date;
