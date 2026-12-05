-- TalentDesk ATS: sample roles and applications
-- Run after schema.sql. Safe to re-run: every insert is skipped when its row already exists.
--
-- Pipeline stage names used in the brief map to the schema as: applied = new, screening = screening,
-- interview_scheduled = interview_scheduled, final_review = interview_completed, offer = offer_sent.
-- Six roles are assigned to manager.review@talentdesk.demo. Candidate emails use example.com and
-- cannot receive mail, so use the staff accounts to explore the pipeline.

begin;

-- Roles

insert into public.jobs
  (slug, title, department, location, employment_type, work_mode, summary,
   description, requirements, salary_min, salary_max, salary_currency, status, published_at)
values
  (
    'staff-backend-engineer',
    'Staff Backend Engineer',
    'Engineering',
    'Austin, TX',
    'full_time',
    'hybrid',
    'Own the services that move applications through the pipeline, and help the team make sound technical decisions.',
    'You will lead design and delivery on our API, background workers and data model. About a third of the role is hands-on code, a third is reviewing designs and pull requests, and a third is working with product and support to decide what is worth building. You will mentor engineers across the team and write the decision notes that keep distributed work moving.',
    array[
      '8+ years building and operating production backend systems',
      'Deep PostgreSQL experience, including schema design and query tuning',
      'A record of leading cross-team technical work without formal authority',
      'Clear writing: design notes, incident reviews and pull request descriptions'
    ],
    165000, 205000, 'USD', 'open', '2026-10-05T14:00:00Z'
  ),
  (
    'security-engineer',
    'Security Engineer',
    'Engineering',
    'Remote (US)',
    'full_time',
    'remote',
    'Find the weak spots in our product before anyone else does, and help engineers fix them early.',
    'You will run threat modeling sessions with feature teams, review authentication and access control changes, and own our dependency and secrets hygiene. You will also respond when something goes wrong and write up what we learned. Our product holds resumes and personal data, so careful access control is part of the job every day.',
    array[
      '5+ years in application security or security-minded software engineering',
      'Hands-on experience with authentication flows, session handling and authorization models',
      'Comfortable reading TypeScript and SQL, and writing small fixes yourself',
      'Able to explain risk to engineers and executives in plain language'
    ],
    155000, 195000, 'USD', 'open', '2026-10-07T14:00:00Z'
  ),
  (
    'senior-product-manager',
    'Senior Product Manager',
    'Product',
    'New York, NY',
    'full_time',
    'hybrid',
    'Decide what we build next for recruiters and hiring managers, and make sure it solves a real problem.',
    'You will own the roadmap for the recruiter and hiring manager workflows: pipeline views, scorecards, interview scheduling and reporting. You will spend time with customers every week, write specs that engineers want to read, and say no to good ideas that are not the best use of the quarter.',
    array[
      '6+ years in product management, ideally on workflow or B2B software',
      'Comfortable with analytics and with interviewing users',
      'Strong written specs and prioritization you can defend',
      'Experience working closely with design and engineering from discovery to launch'
    ],
    150000, 185000, 'USD', 'open', '2026-10-09T14:00:00Z'
  ),
  (
    'product-analyst',
    'Product Analyst',
    'Product',
    'Remote (US)',
    'full_time',
    'remote',
    'Turn pipeline data into clear answers about where hiring teams get stuck.',
    'You will build the reports our customers and our own team rely on: time in stage, source quality, offer acceptance and drop-off between steps. You will work with product managers and engineers to define what we measure and to make sure the numbers can be trusted.',
    array[
      '2+ years in an analytics or data role',
      'Fluent SQL and comfort with a spreadsheet or notebook for analysis',
      'Careful about definitions and about what a metric can and cannot say',
      'Able to present findings to non-specialists'
    ],
    95000, 120000, 'USD', 'open', '2026-10-12T14:00:00Z'
  ),
  (
    'design-systems-designer',
    'Design Systems Designer',
    'Design',
    'Remote (US)',
    'full_time',
    'remote',
    'Maintain the shared components, tokens and guidance our product teams build with.',
    'You will own the design system end to end: color and type tokens, components, accessibility guidance and the documentation that explains when to use each piece. You will work directly with engineers so the design file and the code stay in step, and you will help teams say no to one-off variants.',
    array[
      '4+ years in product design, with real experience on a shared system',
      'Fluent in Figma and comfortable reading front-end code',
      'Working knowledge of accessibility standards and contrast requirements',
      'Good judgment about when a new component is justified'
    ],
    120000, 150000, 'USD', 'open', '2026-10-14T14:00:00Z'
  ),
  (
    'ux-researcher',
    'UX Researcher',
    'Design',
    'Chicago, IL',
    'full_time',
    'hybrid',
    'Learn how recruiters, hiring managers and candidates actually work, and bring it back to the team.',
    'You will plan and run interviews, usability tests and surveys across our three audiences, then turn the findings into decisions the team can act on. You will keep a research library that anyone can search, and you will join product reviews to speak for the people who are not in the room.',
    array[
      '3+ years in user research for a software product',
      'Experience with both interviews and usability testing',
      'Skill at synthesizing findings into short, usable recommendations',
      'Comfortable working with sensitive topics such as job searching'
    ],
    105000, 135000, 'USD', 'open', '2026-10-16T14:00:00Z'
  ),
  (
    'compliance-counsel',
    'Compliance Counsel',
    'Legal & Compliance',
    'New York, NY',
    'full_time',
    'hybrid',
    'Advise the company on hiring regulation, data protection and customer contracts.',
    'You will review customer agreements, keep our privacy and data processing terms current, and advise product and engineering on how hiring regulation affects what we build. That includes automated decision rules, candidate consent, data retention and audits. You will also help customers answer their own compliance questions about our product.',
    array[
      'J.D. and 6+ years practicing, in-house or at a firm, in technology or employment law',
      'Working knowledge of GDPR, CCPA and local rules on automated employment tools',
      'Experience negotiating SaaS agreements and data processing addenda',
      'Able to give practical advice that engineers can act on'
    ],
    160000, 200000, 'USD', 'open', '2026-10-19T14:00:00Z'
  ),
  (
    'privacy-compliance-analyst',
    'Privacy and Compliance Analyst',
    'Legal & Compliance',
    'Remote (US)',
    'full_time',
    'remote',
    'Keep our privacy program, audits and data requests organized and on time.',
    'You will run data subject requests, maintain our records of processing, prepare evidence for customer security reviews and track vendor assessments. You will work with the security engineer and counsel, and you will build the checklists that let a small team stay on top of a large amount of paperwork.',
    array[
      '2+ years in privacy, compliance or risk operations',
      'Familiarity with SOC 2 and GDPR processes',
      'Highly organized, with a habit of documenting decisions',
      'Comfortable explaining requirements to teams who have not read them'
    ],
    85000, 110000, 'USD', 'open', '2026-10-21T14:00:00Z'
  ),
  (
    'operations-program-manager',
    'Operations Program Manager',
    'Operations',
    'Austin, TX',
    'full_time',
    'hybrid',
    'Keep company-wide projects on schedule and make sure nothing important falls between teams.',
    'You will run the planning cycle, track cross-team projects and make sure decisions get written down and followed up. You will also own vendor relationships, the office and travel budget, and the twice-a-year team meetups. This is a role for someone who likes untangling logistics and who is calm when plans change.',
    array[
      '4+ years in operations, program management or chief-of-staff work',
      'Experience running cross-functional projects with no direct reports',
      'Comfortable with budgets and vendor contracts',
      'Excellent written communication and follow-through'
    ],
    100000, 130000, 'USD', 'open', '2026-10-23T14:00:00Z'
  ),
  (
    'people-operations-coordinator',
    'People Operations Coordinator',
    'Operations',
    'Remote (US)',
    'full_time',
    'remote',
    'Make the first week, and every week after it, run smoothly for new and current teammates.',
    'You will run onboarding logistics: equipment, accounts, welcome plans and buddy matching. You will keep the employee records, benefits enrollment and time-off calendar accurate, and answer questions from teammates about policy. You will also collect feedback from new hires and turn it into changes to our setup guides.',
    array[
      '1+ years in HR, people operations or office administration',
      'Careful with confidential information',
      'Comfortable with HR systems and spreadsheets',
      'Warm, prompt communicator who follows through'
    ],
    62000, 78000, 'USD', 'open', '2026-10-26T14:00:00Z'
  )
on conflict (slug) do nothing;

-- Hiring manager assignments (kept off the jobs table because jobs are public)

insert into public.job_managers (job_id, manager_email)
select j.id, 'manager.review@talentdesk.demo'
from public.jobs j
where j.slug in (
  'staff-backend-engineer',
  'security-engineer',
  'senior-product-manager',
  'design-systems-designer',
  'compliance-counsel',
  'operations-program-manager'
)
on conflict (job_id) do nothing;

-- Applications, scorecards and history are staged in one place, then written to their tables.

create temporary table seed_applications (
  slug                  text,
  full_name             text,
  email                 text,
  phone                 text,
  location              text,
  skills_summary        text,
  availability          text,
  work_authorization    text,
  work_setup_answer     text,
  cover_letter          text,
  status                text,
  admin_notes           text,
  applied_days_ago      integer,
  interview_in_hours    integer,
  interview_format      text,
  interview_link        text,
  interviewer_email     text,
  interview_notes       text,
  technical             smallint,
  communication         smallint,
  problem_solving       smallint,
  recommendation        text,
  scorecard_summary     text
) on commit drop;

insert into seed_applications values
  (
    'staff-backend-engineer', 'Lena Hoffmann', 'lena.hoffmann@example.com', '+1 512 555 0141', 'Austin, TX',
    'Nine years of backend work, the last four as a tech lead at a logistics software company. Led a move from a single PostgreSQL instance to read replicas with logical replication, cutting p95 API latency from 840 ms to 210 ms. Daily tools: Go, TypeScript, PostgreSQL, Redis, Terraform. Wrote the on-call runbooks the team still uses and ran about thirty incident reviews.',
    'Four weeks notice', 'Authorized to work in the US', 'Hybrid, two office days a week',
    'I have spent the last four years deciding what our team should not build, and I would like to keep doing that for a product people rely on at a stressful moment of their working lives. I was drawn to the way TalentDesk writes about small pull requests and decision notes; it matches how my best team worked. In my last role I led the move to read replicas and wrote the migration plan as a short document that three teams could comment on before any work started. I am looking for a role where mentoring and hands-on delivery both count.',
    'interview_completed', 'Strong on data modeling and incident handling. Panel finished last Thursday. Waiting on final decision from hiring manager.',
    24, null, null, null, null, null,
    5, 4, 5, 'strong_hire',
    'Walked through a replication migration in clear, careful steps and named the risks before we asked. Her answer on an ambiguous outage was the best of the loop: she narrowed it with two questions and proposed a rollback before a fix. Communication was direct without being curt. I would hire her at staff level.'
  ),
  (
    'security-engineer', 'Sofia Marchetti', 'sofia.marchetti@example.com', '+1 415 555 0178', 'Oakland, CA',
    'Seven years in application security at a payments company and a healthcare startup. Ran threat modeling for over forty features, built an internal tool that flags unsafe session handling in pull requests, and led the response to two production incidents. Comfortable in TypeScript, Python and SQL. OSCP, and a regular speaker at local security meetups.',
    'Available in three weeks', 'US citizen', 'Fully remote',
    'Most of my work has been persuading engineers that a security review can arrive early and be useful. At my last job I started a weekly threat modeling session on a whiteboard, forty minutes at a time, and within a year feature teams were asking for it before design review. Your product holds resumes and personal details, and I want to work somewhere that treats that as an everyday responsibility and not a compliance exercise.',
    'offer_sent', 'Offer sent at the midpoint of the range. Candidate asked for a start date after her notice period. Verbally positive.',
    38, null, null, null, null, null,
    5, 5, 4, 'strong_hire',
    'Her threat model of our candidate sign-in flow found two issues we had not considered, including how an old code behaves after a new one is requested. Explains risk in plain language and offered a fix we could ship that week. Excellent fit for a small team.'
  ),
  (
    'senior-product-manager', 'Daniel Park', 'daniel.park@example.com', '+1 646 555 0113', 'Brooklyn, NY',
    'Eight years in product, five of them on workflow software for operations teams. Owned a scheduling product used by roughly 900 customers and led a redesign that reduced time to book a shift by 40 percent. Runs weekly customer calls, writes short specs, and keeps a public decision log. Strong with SQL and funnel analysis.',
    'Two months notice', 'Authorized to work in the US', 'Hybrid, comfortable with two days in New York',
    'I have been on both sides of the hiring process this year, as a candidate and as an interviewer, and I came away with strong views on how much recruiters lose to bad tooling. I would like to work on the part of the product where a hiring manager decides in ten minutes what a candidate has earned. My last redesign began with twelve customer calls and ended with half the screens we had planned, and I would bring that habit with me.',
    'interview_completed', 'Panel finished earlier this week. Manager feedback is still outstanding.',
    21, null, null, null, null, null,
    null, null, null, null, null
  ),
  (
    'design-systems-designer', 'Aisha Rahman', 'aisha.rahman@example.com', '+1 312 555 0166', 'Chicago, IL',
    'Six years in product design, the last three maintaining a design system of about sixty components used by five product teams. Introduced a token structure that made dark mode a two-week project, and ran an accessibility audit that moved the product from 41 to 7 contrast failures. Fluent in Figma and React, comfortable writing component documentation.',
    'Three weeks', 'Authorized to work in the US', 'Fully remote',
    'I like design systems because they remove arguments nobody enjoys. At my last company I started by listing the questions that came up in every design review, and those became the first components we standardized. I read your note on keeping code as the source of truth with interest, because that was the hardest argument I had to win with designers. I would like to do that work on a smaller team where the system is close to the product.',
    'interview_scheduled', 'Portfolio review was excellent. Second round is with the product design lead and one engineer.',
    15, 72, 'video', 'https://meet.example.com/talentdesk/design-systems-aisha',
    'manager.review@talentdesk.demo',
    'Please bring one component you built that you would change today. We will spend about ten minutes on it.',
    null, null, null, null, null
  ),
  (
    'compliance-counsel', 'Thomas Whitfield', 'thomas.whitfield@example.com', '+1 212 555 0197', 'New York, NY',
    'Eight years practicing technology and employment law, first at a firm and then in-house at an HR software vendor. Negotiated more than 300 customer agreements and data processing addenda, built the company approach to GDPR data subject requests, and advised on the rollout of two automated screening features. J.D., New York bar.',
    'Six weeks', 'US citizen', 'Hybrid, based in New York',
    'In my current role I advise a product team that builds software for hiring decisions. The most useful thing I do is translate rules about automated tools into plain requirements an engineer can test. I would like to move to a smaller company where advice reaches the product while it is still being designed.',
    'interview_completed', 'Strong contract experience; less hands-on with product teams. Debrief scheduled.',
    27, null, null, null, null, null,
    2, 3, 3, 'no_hire',
    'Solid command of contract terms and privacy regulation, but when we gave him a product scenario about candidate consent he stayed at the level of general principles and did not propose anything an engineer could build. We need counsel who works directly with the product team. I would reconsider for a more traditional contracts role.'
  ),
  (
    'operations-program-manager', 'Maria Santos', 'maria.santos@example.com', '+1 737 555 0124', 'Austin, TX',
    'Seven years in operations at two Series B companies. Ran the quarterly planning cycle for 120 people, managed a travel and events budget of 380,000 dollars, and organized three company offsites across two continents. Built the onboarding checklist that cut average time to first commit from five days to two. Excellent with spreadsheets, vendor contracts and calendars.',
    'Immediate', 'Authorized to work in the US', 'Hybrid in Austin',
    'I enjoy the part of operations nobody notices when it works. A new hire who finds everything ready on Monday is the best result I can get. I read about your meetups and your habit of writing decisions down, and it sounds like a team where my approach to follow-through would be welcome.',
    'interview_scheduled', 'Phone screen went well. Next is a conversation with the hiring manager about planning cycles.',
    12, 54, 'phone', null,
    'manager.review@talentdesk.demo',
    'This call is about how you would run our quarterly planning. You do not need to prepare slides.',
    null, null, null, null, null
  ),
  (
    'product-analyst', 'Ethan Brooks', 'ethan.brooks@example.com', '+1 206 555 0132', 'Seattle, WA',
    'Three years as a data analyst at a subscription software company. Built the weekly retention dashboard used by leadership, rewrote a set of SQL models that ran in 4 minutes instead of 40, and ran an analysis that led the team to stop a feature that was not moving activation. SQL, Python, dbt and Mode.',
    'Three weeks', 'Authorized to work in the US', 'Fully remote',
    'I want to work on data about hiring because the questions are concrete: where do candidates drop off, how long do they wait, which sources lead to offers. In my current role I spend a lot of time defining metrics, and I have learned that most disagreements about numbers are really disagreements about definitions.',
    'new', null,
    2, null, null, null, null, null,
    null, null, null, null, null
  ),
  (
    'ux-researcher', 'Jamal Carter', 'jamal.carter@example.com', '+1 773 555 0185', 'Chicago, IL',
    'Four years in user research for a job search platform. Ran over 120 interviews with job seekers and recruiters, led the research behind an application tracker redesign that raised completion by 18 percent, and set up a searchable research repository. Skilled at usability testing, diary studies and survey design.',
    'Four weeks', 'Authorized to work in the US', 'Hybrid, close to Chicago',
    'I have spent four years listening to people describe what it feels like to wait for an answer after applying, and it has changed how I think about product design. I would like to work somewhere that cares about the candidate side as much as the recruiter side.',
    'screening', 'Portfolio is strong. Recruiter screen booked for early next week.',
    9, null, null, null, null, null,
    null, null, null, null, null
  ),
  (
    'privacy-compliance-analyst', 'Naomi Fischer', 'naomi.fischer@example.com', '+1 303 555 0159', 'Denver, CO',
    'Three years in privacy operations at a SaaS company. Ran about 400 data subject requests a year with a 98 percent on-time rate, kept the records of processing current and prepared evidence for two SOC 2 audits. Familiar with GDPR, CCPA and vendor risk reviews. Strong with trackers and checklists.',
    'Two weeks', 'Authorized to work in the US', 'Fully remote',
    'I like privacy work because it rewards being organized and honest. I would like to join a small team where I can help build the program, not only operate it.',
    'new', null,
    1, null, null, null, null, null,
    null, null, null, null, null
  ),
  (
    'people-operations-coordinator', 'Priyanka Desai', 'priyanka.desai@example.com', '+1 404 555 0107', 'Atlanta, GA',
    'Two years in people operations at a 90-person company. Coordinated onboarding for 35 hires, maintained the HR information system and benefits enrollment, and rewrote the new hire setup guide after interviewing the last ten people to join. Comfortable with confidential records and employee questions.',
    'Two weeks', 'Authorized to work in the US', 'Fully remote',
    'The best part of my current job is the Friday conversation with a new hire about what slowed them down. I would like to work on a team that treats those answers as a priority, and I would bring a tested checklist with me.',
    'screening', 'Good communication. Scheduling a screening call.',
    6, null, null, null, null, null,
    null, null, null, null, null
  );

insert into public.applications
  (job_id, full_name, email, phone, location, skills_summary, availability, work_authorization,
   work_setup_answer, cover_letter, status, admin_notes, scorecard_count, scorecard_average,
   scorecard_recommendation, interview_at, interview_format, interview_link, interviewer_email,
   interview_notes, created_at)
select
  j.id, s.full_name, s.email, s.phone, s.location, s.skills_summary, s.availability, s.work_authorization,
  s.work_setup_answer, s.cover_letter, s.status, s.admin_notes,
  case when s.recommendation is null then 0 else 1 end,
  case when s.recommendation is null then null
       else round((s.technical + s.communication + s.problem_solving) / 3.0, 2) end,
  s.recommendation,
  case when s.interview_format is null then null
       else date_trunc('hour', now()) + make_interval(hours => s.interview_in_hours) end,
  s.interview_format, s.interview_link, s.interviewer_email, s.interview_notes,
  now() - make_interval(days => s.applied_days_ago)
from seed_applications s
join public.jobs j on j.slug = s.slug
on conflict do nothing;

insert into public.scorecards
  (application_id, reviewer_email, reviewer_name, technical, communication, problem_solving,
   recommendation, summary, created_at, updated_at)
select
  a.id, 'manager.review@talentdesk.demo', 'Marcus Hale', s.technical, s.communication, s.problem_solving,
  s.recommendation, s.scorecard_summary, now() - make_interval(days => 2), now() - make_interval(days => 2)
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.recommendation is not null
on conflict (application_id, reviewer_email) do nothing;

-- Candidate-visible timeline

insert into public.application_events (application_id, kind, title, body, created_at)
select a.id, 'submitted', 'Application submitted', 'We have received your application.', a.created_at
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where not exists (
  select 1 from public.application_events e where e.application_id = a.id and e.kind = 'submitted'
);

insert into public.application_events (application_id, kind, title, body, created_at)
select
  a.id, 'status',
  case s.status
    when 'screening' then 'In review'
    when 'offer_sent' then 'Offer stage'
    else 'Interview stage'
  end,
  case s.status
    when 'screening' then 'Someone on the hiring team is reading through your application.'
    when 'offer_sent' then 'The team is preparing an offer for you.'
    else 'You have been moved to the interview stage.'
  end,
  least(now(), a.created_at + interval '3 days')
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.status <> 'new'
  and not exists (
    select 1 from public.application_events e where e.application_id = a.id and e.kind = 'status'
  );

insert into public.application_events (application_id, kind, title, body, created_at)
select
  a.id, 'message', 'Interview scheduled',
  'Your ' || s.interview_format || ' interview is booked. The date, time and joining details are in the next steps section above.',
  least(now(), a.created_at + interval '5 days')
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.interview_format is not null
  and not exists (
    select 1 from public.application_events e where e.application_id = a.id and e.kind = 'message'
  );

-- Internal audit log

insert into public.application_audit (application_id, action, actor_name, actor_role, detail, created_at)
select a.id, 'application_submitted', s.full_name, 'candidate', 'Application received', a.created_at
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where not exists (
  select 1 from public.application_audit x where x.application_id = a.id and x.action = 'application_submitted'
);

insert into public.application_audit
  (application_id, action, actor_name, actor_role, from_status, to_status, created_at)
select a.id, 'stage_changed', 'Rachel Nguyen', 'recruiter', 'new', s.status,
       least(now(), a.created_at + interval '3 days')
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.status <> 'new'
  and not exists (
    select 1 from public.application_audit x where x.application_id = a.id and x.action = 'stage_changed'
  );

insert into public.application_audit (application_id, action, actor_name, actor_role, detail, created_at)
select a.id, 'interview_scheduled', 'Rachel Nguyen', 'recruiter',
       initcap(s.interview_format) || ' interview booked', least(now(), a.created_at + interval '5 days')
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.interview_format is not null
  and not exists (
    select 1 from public.application_audit x where x.application_id = a.id and x.action = 'interview_scheduled'
  );

insert into public.application_audit (application_id, action, actor_name, actor_role, detail, created_at)
select a.id, 'scorecard_submitted', 'Marcus Hale', 'hiring_manager', 'Scorecard submitted', now() - make_interval(days => 2)
from seed_applications s
join public.jobs j on j.slug = s.slug
join public.applications a on a.job_id = j.id and lower(a.email) = lower(s.email)
where s.recommendation is not null
  and not exists (
    select 1 from public.application_audit x where x.application_id = a.id and x.action = 'scorecard_submitted'
  );

commit;
