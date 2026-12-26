-- Only run against an empty temporary PostgreSQL database.
create role authenticated;
create role anon;
create role service_role bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
\ir ../supabase/schema.sql
set role service_role;
do $$
declare
  app applications%rowtype;
  saved jsonb;
begin
  insert into applications(job_id, full_name, email, updated_at)
    select id, 'Test Applicant', 'sample@example.com', now() - interval '1 minute' from jobs limit 1
    returning * into strict app;
  begin
    perform apply_hiring_change(app.id, app.updated_at, '{"status":"screening"}', 'Staff', null,
      '[{"action":"stage_changed"},{"action":"invalid"}]', '[]');
    raise exception 'Expected audit failure';
  exception when check_violation then
    if sqlerrm not like '%application_audit_action_check%' then raise; end if;
  end;
  if exists(select from application_audit where application_id=app.id)
    or (select status from applications where id=app.id) <> 'new'
    then raise exception 'Partial change persisted'; end if;
  saved := apply_hiring_change(app.id, app.updated_at, '{"status":"withdrawn"}', 'Candidate', app.email,
    '[{"action":"candidate_withdrew"}]', '[{"kind":"withdrawn","title":"Application withdrawn","body":"Withdrawn"}]');
  if saved->>'status' is distinct from 'withdrawn' or saved->'job'->>'title' is null
    or (select count(*) from application_events where application_id=app.id) <> 1
    or (select count(*) from application_audit where application_id=app.id) <> 1
    then raise exception 'Incomplete withdrawal'; end if;
  if apply_hiring_change(app.id,app.updated_at,'{"admin_notes":"stale"}','Staff',null,
    '[{"action":"notes_updated"}]','[]') is not null then raise exception 'Stale write accepted'; end if;
  if apply_hiring_change(app.id,(saved->>'updated_at')::timestamptz,'{"status":"screening"}','Staff',null,
    '[{"action":"stage_changed"}]','[]') is not null then raise exception 'Withdrawal overwritten'; end if;
end $$;
