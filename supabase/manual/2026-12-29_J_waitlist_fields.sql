-- Block J: the waiting list asks the same questions as the application.
-- RUN BEFORE DEPLOYING the code that sends them. The columns are optional, so
-- the previous code keeps working and people already on the list stay valid.

alter table public.application_waitlist
  add column if not exists first_name text check (char_length(first_name) <= 100),
  add column if not exists last_name text check (char_length(last_name) <= 100),
  add column if not exists phone text check (char_length(phone) <= 20),
  add column if not exists degree_programme text check (char_length(degree_programme) <= 150),
  add column if not exists motivation text check (char_length(motivation) <= 3000);
