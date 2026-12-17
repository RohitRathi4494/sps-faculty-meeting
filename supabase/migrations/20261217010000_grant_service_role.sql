-- Newer Supabase projects no longer grant table privileges by default.
-- The app talks to the database only from the server with the service-role key,
-- so only service_role gets access; anon/authenticated stay locked out.
grant usage on schema public to service_role;
grant select, insert, update, delete on
  departments, staff, meetings, meeting_invitees, agenda_items,
  teacher_points, action_items, email_log
to service_role;
