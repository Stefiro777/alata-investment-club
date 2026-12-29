-- Engineering and Legal: two plain-member roles, and the invitations for them.
alter table public.club_members drop constraint club_members_role_check;
alter table public.club_members add constraint club_members_role_check
  check (role = any (array['member','engineering','legal','lab','media','career','events','alumni','bod','director']));

alter table public.invites drop constraint invites_team_check;
alter table public.invites add constraint invites_team_check
  check (team = any (array['lab','events','media','alumni','member','engineering','legal']));
