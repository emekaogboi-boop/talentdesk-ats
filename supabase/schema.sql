-- TalentDesk ATS: jobs + applications
-- Safe to re-run: every statement is idempotent.
--
-- Admin access: a user is staff when their JWT carries app_metadata.role set to
-- 'recruiter' (or the original 'admin', treated as a recruiter) or 'hiring_manager'.
-- app_metadata can only be written with the service role key, so users cannot
-- promote themselves. Grant a recruiter with:
--
--   update auth.users
--   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"recruiter"}'
--   where email = 'you@company.com';
--
-- Use '{"role":"hiring_manager"}' for hiring managers, then assign them to jobs in the recruiter
-- dashboard (the job form's "Hiring manager email" field).
-- The user must sign out and back in to pick up the new claim.

begin;

-- Helpers

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') in ('admin', 'recruiter');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Jobs

create table if not exists public.jobs (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null,
  title            text not null,
  department       text not null,
  location         text not null,
  employment_type  text not null default 'full_time',
  work_mode        text not null default 'onsite',
  summary          text not null default '',
  description      text not null default '',
  requirements     text[] not null default '{}',
  salary_min       integer,
  salary_max       integer,
  salary_currency  text not null default 'USD',
  status           text not null default 'draft',
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint jobs_slug_key unique (slug),
  constraint jobs_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint jobs_title_length check (char_length(title) between 3 and 150),
  constraint jobs_employment_type_check
    check (employment_type in ('full_time', 'part_time', 'contract', 'internship')),
  constraint jobs_work_mode_check
    check (work_mode in ('onsite', 'hybrid', 'remote')),
  constraint jobs_status_check
    check (status in ('draft', 'open', 'closed')),
  constraint jobs_salary_range_check
    check (
      (salary_min is null or salary_min >= 0)
      and (salary_max is null or salary_max >= 0)
      and (salary_min is null or salary_max is null or salary_min <= salary_max)
    ),
  constraint jobs_salary_currency_check check (salary_currency ~ '^[A-Z]{3}$')
);

create index if not exists jobs_status_published_at_idx
  on public.jobs (status, published_at desc);

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

-- Applications
-- on delete restrict: removing a job must never silently wipe its applicants.
-- Close a job instead of deleting it.

create table if not exists public.applications (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.jobs (id) on delete restrict,
  full_name     text not null,
  email         text not null,
  phone         text,
  resume_url    text,
  linkedin_url  text,
  cover_letter  text,
  status        text not null default 'new',
  admin_notes   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint applications_full_name_length check (char_length(full_name) between 2 and 120),
  constraint applications_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint applications_email_length check (char_length(email) <= 254),
  constraint applications_phone_length check (phone is null or char_length(phone) <= 40),
  constraint applications_resume_url_check
    check (resume_url is null or (resume_url ~* '^https?://' and char_length(resume_url) <= 2048)),
  constraint applications_linkedin_url_check
    check (linkedin_url is null or (linkedin_url ~* '^https?://' and char_length(linkedin_url) <= 2048)),
  constraint applications_cover_letter_length
    check (cover_letter is null or char_length(cover_letter) <= 5000),
  constraint applications_status_check
    check (status in ('new', 'reviewing', 'interview', 'offer', 'hired', 'rejected'))
);

-- Columns added after the first release. Safe on new and existing databases.
alter table public.applications add column if not exists github_url text;
alter table public.applications add column if not exists resume_path text;
alter table public.applications add column if not exists resume_filename text;
alter table public.applications add column if not exists resume_size integer;
alter table public.applications add column if not exists location text;
alter table public.applications add column if not exists skills_summary text;
alter table public.applications add column if not exists availability text;
alter table public.applications add column if not exists work_authorization text;
alter table public.applications add column if not exists work_setup_answer text;

alter table public.applications drop constraint if exists applications_screening_length;
alter table public.applications add constraint applications_screening_length check (
  char_length(coalesce(location, '')) <= 150
  and char_length(coalesce(skills_summary, '')) <= 2000
  and char_length(coalesce(availability, '')) <= 200
  and char_length(coalesce(work_authorization, '')) <= 200
  and char_length(coalesce(work_setup_answer, '')) <= 200
);
alter table public.applications drop constraint if exists applications_github_url_check;
alter table public.applications add constraint applications_github_url_check
  check (github_url is null or (github_url ~* '^https?://' and char_length(github_url) <= 2048));

alter table public.applications drop constraint if exists applications_resume_size_check;
alter table public.applications add constraint applications_resume_size_check
  check (resume_size is null or resume_size between 1 and 5242880);

-- Pipeline stages: candidates can withdraw from the portal, and recruiters use a longer pipeline.
-- Rows written with the original stage names are renamed first so the new constraint accepts them.
alter table public.applications drop constraint if exists applications_status_check;
update public.applications set status = 'recruiter_review' where status = 'reviewing';
update public.applications set status = 'interview_scheduled' where status = 'interview';
update public.applications set status = 'offer_sent' where status = 'offer';
alter table public.applications add constraint applications_status_check
  check (status in (
    'new', 'screening', 'recruiter_review', 'manager_review', 'shortlisted',
    'interview_scheduled', 'interview_completed', 'offer_pending', 'offer_sent',
    'hired', 'rejected', 'withdrawn'
  ));

-- Number of hiring manager scorecards on the application. Kept in step by the API; it drives
-- the "Pending Manager Feedback" queue.
alter table public.applications add column if not exists scorecard_count integer not null default 0;
alter table public.applications drop constraint if exists applications_scorecard_count_check;
alter table public.applications add constraint applications_scorecard_count_check check (scorecard_count >= 0);

-- Hiring managers, scorecards and audit log
-- Which hiring manager (by login email) reviews candidates for a job. Kept off the jobs table
-- because jobs are publicly readable.
create table if not exists public.job_managers (
  job_id         uuid primary key references public.jobs (id) on delete cascade,
  manager_email  text not null,

  constraint job_managers_email_lowercase check (manager_email = lower(manager_email))
);

create index if not exists job_managers_email_idx on public.job_managers (manager_email);

-- One structured scorecard per reviewer per application. Ratings are 1-5.
create table if not exists public.scorecards (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications (id) on delete cascade,
  reviewer_email  text not null,
  reviewer_name   text not null,
  technical       smallint not null,
  communication   smallint not null,
  problem_solving smallint not null,
  recommendation  text not null,
  summary         text not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint scorecards_one_per_reviewer unique (application_id, reviewer_email),
  constraint scorecards_ratings_check
    check (technical between 1 and 5 and communication between 1 and 5 and problem_solving between 1 and 5),
  constraint scorecards_recommendation_check
    check (recommendation in ('strong_hire', 'hire', 'no_hire')),
  constraint scorecards_summary_length check (char_length(summary) between 10 and 3000)
);

-- Internal history of who changed what. Never shown to candidates (unlike application_events).
create table if not exists public.application_audit (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications (id) on delete cascade,
  action          text not null,
  actor_name      text not null,
  actor_role      text not null,
  from_status     text,
  to_status       text,
  detail          text,
  created_at      timestamptz not null default now(),

  constraint application_audit_action_check
    check (action in ('application_submitted', 'stage_changed', 'notes_updated', 'scorecard_submitted', 'candidate_withdrew')),
  constraint application_audit_role_check
    check (actor_role in ('recruiter', 'hiring_manager', 'candidate', 'system')),
  constraint application_audit_detail_length check (detail is null or char_length(detail) <= 500)
);

create index if not exists scorecards_application_idx on public.scorecards (application_id, updated_at desc);
create index if not exists application_audit_application_idx on public.application_audit (application_id, created_at desc);

drop trigger if exists scorecards_set_updated_at on public.scorecards;
create trigger scorecards_set_updated_at
  before update on public.scorecards
  for each row execute function public.set_updated_at();

-- Interview scheduling
-- The latest booking lives on the application. interview_notes are shared with the candidate
-- (portal and notification emails); admin_notes never are. All five columns are null until an
-- interview is scheduled.
alter table public.applications add column if not exists interview_at timestamptz;
alter table public.applications add column if not exists interview_format text;
alter table public.applications add column if not exists interviewer_email text;
alter table public.applications add column if not exists interview_link text;
alter table public.applications add column if not exists interview_notes text;

alter table public.applications drop constraint if exists applications_interview_check;
alter table public.applications add constraint applications_interview_check check (
  (interview_format is null or interview_format in ('video', 'phone', 'onsite'))
  and (interview_at is null) = (interview_format is null)
  and (interviewer_email is null
       or (interviewer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(interviewer_email) <= 254))
  and (interview_link is null or (interview_link ~* '^https?://' and char_length(interview_link) <= 2048))
  and char_length(coalesce(interview_notes, '')) <= 1000
);

alter table public.application_audit drop constraint if exists application_audit_action_check;
alter table public.application_audit add constraint application_audit_action_check
  check (action in (
    'application_submitted', 'stage_changed', 'notes_updated', 'scorecard_submitted',
    'interview_scheduled', 'candidate_withdrew'
  ));

-- Pipeline sorting and filtering
-- scorecard_average is the mean of every criterion across all scorecards (1-5) and
-- scorecard_recommendation is the most recent scorecard's recommendation. The API keeps both in step
-- with scorecard_count; the update below fills them in for scorecards saved before these columns existed.
alter table public.applications add column if not exists scorecard_average numeric(3, 2);
alter table public.applications add column if not exists scorecard_recommendation text;

alter table public.applications drop constraint if exists applications_scorecard_summary_check;
alter table public.applications add constraint applications_scorecard_summary_check check (
  (scorecard_average is null or scorecard_average between 1 and 5)
  and (scorecard_recommendation is null or scorecard_recommendation in ('strong_hire', 'hire', 'no_hire'))
);

update public.applications a
set scorecard_average = s.average,
    scorecard_recommendation = s.recommendation
from (
  select application_id,
         round(avg((technical + communication + problem_solving) / 3.0), 2) as average,
         (array_agg(recommendation order by updated_at desc))[1] as recommendation
  from public.scorecards
  group by application_id
) s
where a.id = s.application_id
  and a.scorecard_average is null;

-- Sorts the pipeline by stage order rather than alphabetically.
alter table public.applications add column if not exists status_rank smallint generated always as (
  case status
    when 'new' then 0
    when 'screening' then 1
    when 'recruiter_review' then 2
    when 'manager_review' then 3
    when 'shortlisted' then 4
    when 'interview_scheduled' then 5
    when 'interview_completed' then 6
    when 'offer_pending' then 7
    when 'offer_sent' then 8
    when 'hired' then 9
    when 'rejected' then 10
    when 'withdrawn' then 11
    else 12
  end
) stored;

create index if not exists applications_status_rank_idx on public.applications (status_rank, created_at desc);
create index if not exists applications_scorecard_average_idx
  on public.applications (scorecard_average desc nulls last, created_at desc);
create index if not exists application_audit_stage_idx
  on public.application_audit (application_id, created_at) where action = 'stage_changed';

alter table public.job_managers enable row level security;
alter table public.scorecards enable row level security;
alter table public.application_audit enable row level security;
revoke all on public.job_managers from anon, authenticated;
revoke all on public.scorecards from anon, authenticated;
revoke all on public.application_audit from anon, authenticated;
-- No policies: only the API (service role key) reads or writes these tables.

-- Candidate portal
-- application_events is the candidate-visible history shown in the portal. Never
-- write internal notes here: everything in this table can be shown to the candidate.
create table if not exists public.application_events (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications (id) on delete cascade,
  kind            text not null,
  title           text not null,
  body            text,
  created_at      timestamptz not null default now(),

  constraint application_events_kind_check
    check (kind in ('submitted', 'status', 'message', 'withdrawn')),
  constraint application_events_text_length
    check (char_length(title) <= 200 and (body is null or char_length(body) <= 2000))
);

create index if not exists application_events_application_idx
  on public.application_events (application_id, created_at desc);

-- Reusable profile and preferences, keyed by the lowercase email used to apply.
create table if not exists public.candidate_profiles (
  email           text primary key,
  full_name       text not null,
  phone           text,
  location        text,
  skills_summary  text,
  linkedin_url    text,
  github_url      text,
  email_updates   boolean not null default true,
  sms_updates     boolean not null default false,
  talent_pool     boolean not null default false,
  updated_at      timestamptz not null default now(),

  constraint candidate_profiles_email_lowercase check (email = lower(email)),
  constraint candidate_profiles_full_name_length check (char_length(full_name) between 2 and 120),
  constraint candidate_profiles_phone_length check (phone is null or char_length(phone) <= 40),
  constraint candidate_profiles_location_length check (location is null or char_length(location) <= 150),
  constraint candidate_profiles_skills_length check (skills_summary is null or char_length(skills_summary) <= 2000),
  constraint candidate_profiles_linkedin_check
    check (linkedin_url is null or (linkedin_url ~* '^https?://' and char_length(linkedin_url) <= 2048)),
  constraint candidate_profiles_github_check
    check (github_url is null or (github_url ~* '^https?://' and char_length(github_url) <= 2048))
);

alter table public.application_events enable row level security;
alter table public.candidate_profiles enable row level security;
revoke all on public.application_events from anon, authenticated;
revoke all on public.candidate_profiles from anon, authenticated;
-- No policies: only the API (service role key) reads or writes these tables.

-- One-time sign-in codes for the candidate portal and status page. Only an HMAC of the code is
-- stored. A code expires after 10 minutes, works once, and locks after 5 wrong tries (the API enforces
-- the attempt count). A new code for the same email replaces the old one.
create table if not exists public.candidate_login_codes (
  id           uuid primary key default gen_random_uuid(),
  email        text not null,
  code_hash    text not null,
  attempts     integer not null default 0,
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now(),

  constraint candidate_login_codes_email_lowercase check (email = lower(email))
);

create index if not exists candidate_login_codes_email_idx
  on public.candidate_login_codes (email, created_at desc);

alter table public.candidate_login_codes enable row level security;
revoke all on public.candidate_login_codes from anon, authenticated;

-- Resume files (PDF or DOCX) live in a private bucket. No storage policies are created, so only
-- the service role key (used by the API) can read or write them; admins preview
-- and download through /api/applications/[id]/resume.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes', 'resumes', false, 5242880,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Foreign key index plus one application per person per job.
create index if not exists applications_job_id_idx
  on public.applications (job_id);

create unique index if not exists applications_job_email_key
  on public.applications (job_id, lower(email));

create index if not exists applications_status_created_at_idx
  on public.applications (status, created_at desc);

drop trigger if exists applications_set_updated_at on public.applications;
create trigger applications_set_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- Row-Level Security

alter table public.jobs enable row level security;
alter table public.applications enable row level security;

-- Privileges: start from nothing, then grant only what each role needs.
revoke all on public.jobs from anon, authenticated;
revoke all on public.applications from anon, authenticated;

grant select on public.jobs to anon, authenticated;
grant insert, update, delete on public.jobs to authenticated;

-- Visitors get no direct access to applications. New applications go through
-- the API, which rate-limits them and hides duplicates. A direct insert with the
-- public anon key would skip both and expose "duplicate key" errors that reveal
-- whether an email has already applied.
grant select, update, delete on public.applications to authenticated;

-- Jobs: everyone sees open roles; admins see and manage everything.
drop policy if exists "Public can read open jobs" on public.jobs;
create policy "Public can read open jobs"
  on public.jobs for select
  to anon, authenticated
  using (status = 'open');

drop policy if exists "Admins can read all jobs" on public.jobs;
create policy "Admins can read all jobs"
  on public.jobs for select
  to authenticated
  using ((select public.is_admin()));

drop policy if exists "Admins can insert jobs" on public.jobs;
create policy "Admins can insert jobs"
  on public.jobs for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Admins can update jobs" on public.jobs;
create policy "Admins can update jobs"
  on public.jobs for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins can delete jobs" on public.jobs;
create policy "Admins can delete jobs"
  on public.jobs for delete
  to authenticated
  using ((select public.is_admin()));

-- Applications: only admins can read or change them. Inserts come from the API
-- through the service role key, which bypasses RLS.
-- Drop the old public insert policy on databases created from an earlier version.
drop policy if exists "Public can apply to open jobs" on public.applications;

drop policy if exists "Admins can read applications" on public.applications;
create policy "Admins can read applications"
  on public.applications for select
  to authenticated
  using ((select public.is_admin()));

drop policy if exists "Admins can update applications" on public.applications;
create policy "Admins can update applications"
  on public.applications for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins can delete applications" on public.applications;
create policy "Admins can delete applications"
  on public.applications for delete
  to authenticated
  using ((select public.is_admin()));

-- Seed data

insert into public.jobs
  (slug, title, department, location, employment_type, work_mode, summary,
   description, requirements, salary_min, salary_max, status, published_at)
values
  (
    'senior-frontend-engineer',
    'Senior Frontend Engineer',
    'Engineering',
    'Austin, TX',
    'full_time',
    'hybrid',
    'Build the interfaces our customers use every day.',
    'You will own large parts of our React and Next.js codebase, work closely with design, and mentor engineers on the team.',
    array[
      '5+ years building production web apps',
      'Strong TypeScript and React skills',
      'Experience with accessibility and performance work',
      'Clear written communication'
    ],
    130000, 170000, 'open', now()
  ),
  (
    'product-designer',
    'Product Designer',
    'Design',
    'Remote (US)',
    'full_time',
    'remote',
    'Shape how people experience our product from first sketch to shipped feature.',
    'You will run discovery, prototype flows, and partner with engineers to ship polished work. You will also help evolve our design system.',
    array[
      '3+ years designing web or mobile products',
      'A portfolio showing end-to-end product thinking',
      'Fluent in Figma and design systems',
      'Comfortable working directly with engineers'
    ],
    95000, 125000, 'open', now()
  ),
  (
    'customer-success-manager',
    'Customer Success Manager',
    'Customer Success',
    'New York, NY',
    'full_time',
    'onsite',
    'Help our customers get real value and stay with us.',
    'You will manage a book of accounts, run onboarding and quarterly reviews, and feed what you learn back to product and sales.',
    array[
      '2+ years in customer success or account management',
      'Comfortable presenting to customer stakeholders',
      'Good judgment on when to escalate',
      'Experience with a CRM such as HubSpot or Salesforce'
    ],
    70000, 90000, 'open', now()
  )
on conflict (slug) do nothing;

-- Role grants. Only service_role receives broad privileges; anon and authenticated
-- retain only the explicit table grants and RLS policies defined above.
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all functions in schema public to service_role;

-- Apply the stage, interview, history and candidate timeline as one transaction.
create or replace function public.apply_hiring_change(
  p_id uuid, p_version timestamptz, p_patch jsonb, p_actor text,
  p_email text, p_audit jsonb, p_events jsonb
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  old_row applications%rowtype;
  changed applications%rowtype;
  result jsonb;
begin
  select * into old_row from applications where id = p_id for update;
  if not found or old_row.updated_at is distinct from p_version then return null; end if;
  if p_email is not null and (old_row.email <> p_email or p_patch <> '{"status":"withdrawn"}'::jsonb)
    then return null; end if;
  if old_row.status = 'withdrawn' and (p_patch ? 'interview_at' or
      coalesce(p_patch->>'status', old_row.status) <> 'withdrawn') then return null; end if;

  changed := jsonb_populate_record(old_row, p_patch);
  update applications set status = changed.status, admin_notes = changed.admin_notes,
    interview_at = changed.interview_at, interview_format = changed.interview_format,
    interviewer_email = changed.interviewer_email, interview_link = changed.interview_link,
    interview_notes = changed.interview_notes
    where id = p_id returning * into changed;

  insert into application_audit(application_id, action, actor_name, actor_role, from_status, to_status, detail)
    select p_id, a.action, p_actor, case when p_email is null then 'recruiter' else 'candidate' end,
      case when a.action in ('stage_changed','candidate_withdrew') then old_row.status end,
      case when a.action in ('stage_changed','candidate_withdrew') then changed.status end, a.detail
    from jsonb_to_recordset(p_audit) as a(action text, detail text);
  if not found then raise exception 'Missing audit record'; end if;

  insert into application_events(application_id, kind, title, body)
    select p_id, e.kind, e.title, e.body
    from jsonb_to_recordset(p_events) as e(kind text, title text, body text);
  select to_jsonb(changed) || jsonb_build_object('job', to_jsonb(j)) into result
    from (select id, slug, title, department, requirements from jobs where id = changed.job_id) j;
  return result;
end;
$$;
revoke all on function public.apply_hiring_change(uuid,timestamptz,jsonb,text,text,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_hiring_change(uuid,timestamptz,jsonb,text,text,jsonb,jsonb)
  to service_role;

commit;
