<img src="app/icon.svg" alt="" width="52" />

# TalentDesk ATS

TalentDesk tracks applications from submission to a hiring decision. Recruiters manage the pipeline, managers review assigned candidates, and applicants see a timeline without internal notes.

**Next.js · TypeScript · PostgreSQL / Supabase · Tailwind CSS · Vitest**

[Run locally](#local-setup) · [Architecture](#architecture) · [Screening logic](#screening-insights) · [API](#api)

## Try the hiring workflow

The portfolio preview for this branch uses sample data. A Vercel preview build generates server-only session keys. Supabase, SMTP and outbound webhooks are disabled in that sandbox. State is in memory and can reset between requests. Production retains its existing configuration.

Run `npm ci` and `npm run dev` with no environment variables. Open [localhost:3000](http://localhost:3000) to use the in-memory sample data. Restarting the server resets the demo.

1. **Apply** — Browse the careers board, open a role and submit a sample application. Visit [the journal](http://localhost:3000/journal) for illustrated stories about interviews, engineering and pay.
2. **Review** — Choose the demo recruiter at [staff login](http://localhost:3000/login). Select **Take a tour** to visit all five workspaces. Open an application and compare the screening summary with the submitted evidence.
3. **Score** — Switch to the demo hiring manager at staff login. Open an assigned role and submit feedback.
4. **Check the candidate view** — Open [the portal](http://localhost:3000/portal) as Maya Chen. Compare her application timeline with the staff view.

The company stories and demo profiles are fictional. Use sample information when exploring the app.

## Recruiter tools

- **Applicants → Stage board** groups the current filtered page. Drag cards or choose a stage by keyboard or touch. Scheduling opens the interview form. Withdrawn applications stay locked.
- **Calendar** displays interview dates in the browser's local time. Open a candidate to reschedule. **Alerts** lists pending reviews, feedback and offers. Use Refresh to reload the queue.
- **Analytics** filters open role cards by department. The conversion funnel and totals remain company-wide.
- **Journal** searches full article text, authors and topics. Use the topic selector to narrow the results.

## Product tour

| Careers board | Recruiter dashboard |
| --- | --- |
| [![Search open roles](docs/screenshots/careers-board.jpg)](docs/screenshots/careers-board.jpg) | [![Review applicants](docs/screenshots/recruiter-dashboard.jpg)](docs/screenshots/recruiter-dashboard.jpg) |
| **Hiring manager workspace** | **Candidate portal** |
| [![Score an application](docs/screenshots/hiring-manager.jpg)](docs/screenshots/hiring-manager.jpg) | [![Track an application](docs/screenshots/candidate-portal.jpg)](docs/screenshots/candidate-portal.jpg) |

| **Stage board** | **Journal** |
| --- | --- |
| [![Group candidates by stage](docs/screenshots/stage-board.jpg)](docs/screenshots/stage-board.jpg) | [![Browse the journal](docs/screenshots/journal.jpg)](docs/screenshots/journal.jpg) |

To capture full-resolution PNGs for review, start the local demo with `npm run dev` in a clean checkout. In another terminal run the following commands. The script captures the four views above, the journal, a full article, a mobile preview and the hiring board using a fresh Chromium session for each page.

```sh
npm install --no-save --package-lock=false playwright@1.56.1 @axe-core/playwright@4.10.2
npx playwright install chromium
node scripts/screenshots.mjs
```

### Browser checks

The gallery workflow uses a fresh demo session for each view. It checks the five-step tour, the mobile theme switcher, article filters and recruiter navigation. Search the workflow logs for `REVIEW` to see automated accessibility findings, document overflow and navigation load times. These measurements use the local development server and do not estimate production speed. The screenshots above are compressed copies of the desktop captures.

## What it does

**Candidates**
- Browse open roles from a Midnight Navy landing page. The search pill (role and location) and the sticky filter sidebar (department, work mode, employment type) narrow the list together; active filters show as removable pills with a **Clear all** link. Roles published in the last 14 days get the brass top accent and a NEW tag.
- Read the full role (summary, description, requirements, salary range).
- Apply with a name, email, an optional résumé (drag and drop, up to 5 MB), LinkedIn and GitHub / portfolio links, and a cover note.
- Check the review stage of your applications at `/status`. Verify the email you applied with using a one-time code; the page then shows only role titles, stages and dates.
- Sign in to the candidate portal at `/portal` with a one-time code sent to the email you applied with. It shows each application with a simplified status, the next expected step, a communication history, and a **Withdraw application** button (`PATCH /api/applications/[id]` with `{"status":"withdrawn"}`). The **My Profile** tab stores reusable contact details, a skills summary, and communication/privacy preferences. Internal statuses and recruiter notes are never sent to the portal: `lib/candidate-portal.ts` is the single place that maps them to candidate-facing wording.

**Recruiters** (`/admin`)
- The candidate drawer opens with **Screening insights** (see [Screening insights](#screening-insights)): an application brief, a role-alignment breakdown with verbatim excerpts, and interview prompts for the requirements the application doesn't evidence.
- An **Action Required** bar at the top of the dashboard counts *New Applications Awaiting Review*, *Pending Manager Feedback* (manager review or interview completed, with no scorecard yet) and *Offers Awaiting Decision* (offer pending or sent). Click a card to filter the applicant list to that queue.
- Create, edit, publish, close, and reopen jobs. Drafts stay hidden from the public. A job can name a **hiring manager** by email; that assignment is internal and never appears on public job data.
- Review applicants with multi-field search (name, email, skills and recruiter notes), filters for stage, role and manager recommendation, pagination, and sorting by applied date, pipeline stage order or manager rating (column headers or the sort menu). Each row shows the average manager rating and latest recommendation. Open **View details** for the candidate drawer: contact info, resume preview/download, the interview booking, the hiring managers' scorecards, **Internal recruiter notes** (never sent to `/portal` or to hiring managers) and an **Audit & stage history** log of every stage change, note edit, scorecard, interview booking and withdrawal.
- Tick up to three applicants and choose **Compare** for a side-by-side view of stage, qualifications, resume highlights and manager scorecards.
- Choose **Export CSV** to download every applicant matching the current search, filters and sort (recruiter notes are left out, and cells that start with `=`, `+`, `-` or `@` are escaped so spreadsheets don't run them as formulas).
- Open the **Analytics** tab for stage-by-stage conversion, average time in each stage and progress for every open role.
- Move applicants through `new`, `screening`, `recruiter_review`, `manager_review`, `shortlisted`, `interview_scheduled`, `interview_completed`, `offer_pending`, `offer_sent`, `hired` and `rejected`. Candidates can also move themselves to `withdrawn`. Moving someone to `interview_scheduled` opens a form for the date and time, format (video, phone or on-site), interviewer email, meeting link and notes; the same form reschedules from the drawer. The time, format, link and notes show on the candidate's portal card and timeline; the interviewer's email and recruiter notes never do.
- Track open roles, total applicants, and scheduled interviews on the dashboard.

**Hiring managers** (`/manager`)
- See only the open roles assigned to them and the candidates in `manager_review`, `shortlisted`, `interview_scheduled` or `interview_completed` for those roles. They never see recruiter notes, the audit log, other managers' scorecards, or candidates on other roles.
- Open **Screening insights** in the candidate drawer for the same brief, alignment breakdown and targeted prompts, built only from the fields the candidate submitted.
- Use the standardized interview questions (`lib/interview-questions.ts`) and fill in a structured scorecard: 1-5 ratings for Technical / Role Skill, Communication and Problem Solving, a Strong Hire / Hire / No Hire recommendation, and summary feedback. One scorecard per manager per candidate; resubmitting updates it. It shows up in the recruiter's candidate drawer right away.

Internal stages map to the simplified candidate labels in one place, `lib/candidate-portal.ts`: `new` is "Application received"; `screening`, `recruiter_review`, `manager_review` and `shortlisted` are "In review"; `interview_scheduled`, `interview_completed` and `offer_pending` are "Interview stage"; `offer_sent` is "Offer stage". `/portal` and `/status` only ever return those labels. Moving between two stages that look the same to the candidate adds no timeline entry.

## Screening insights

`lib/screening-insights.ts` turns a job's requirements and a candidate's submitted application into a decision-support summary for the recruiter drawer and the hiring manager workspace. The TypeScript matcher runs locally and returns the same result for identical inputs. Reviewers can check each match against the original text.

- **Role alignment.** Each requirement is reduced to its meaningful words (aliases such as `js` and `nodejs` are normalised). It is *evidenced* when the application's skills, cover note or work setup text contains them, *partly evidenced* when only some appear, and *not found* when none do. Each item lists the words found and not found, plus up to two excerpts copied verbatim from the application. Requirements that mention years get a note that the application can't confirm them.
- **Interview prompts.** For requirements that are missing, can't be compared or only partly covered, it picks questions from `lib/interview-questions.ts` (matched to the Technical, Communication or Problem Solving criterion) and adds a follow-up naming the gap.
- **Application brief.** A short summary of what the candidate submitted: role, location, skills listed, links and resume on file, start date and the first sentences of the cover note. It never infers experience that isn't written down.

It does not score, rank or reject anyone, and it cannot read the resume file; the panel says so. A person makes every decision. To support this view, `ApplicationWithJob.job` and the manager workspace roles now include the job's `requirements`.

## Interface (Capitol design system)

The public pages, candidate portal, recruiter dashboard and manager workspace share one editorial style.

- **Type.** Fraunces (display serif, headings and the hero), Inter (interface text, with the `cv11` and `ss01` features on) and JetBrains Mono (uppercase metadata, status badges and tabular numbers), loaded with `next/font/google`. The build downloads these fonts, so it needs internet access.
- **Colour.** Semantic tokens live in `app/globals.css` as CSS variables and are exposed to Tailwind through `@theme` (`bg-canvas`, `bg-surface`, `border-line`, `text-ink`, `text-muted`, `bg-cta`, `text-success`, and so on). Light mode uses Ivory, Pure White, Parchment and Stone with Midnight Navy, Burgundy and Antique Brass accents. Midnight dark mode swaps in navy surfaces, ivory text and a Brass call to action.
- **Theme toggle.** Light, System and Midnight, in the site header, the recruiter sidebar and the manager header. The choice is saved in `localStorage` (`talentdesk-theme`) and applied before first paint; System follows `prefers-color-scheme`.
- **States.** Lists and panels show shimmer skeletons while loading, dashed empty states and inline error alerts with a retry, and every control has a visible focus ring. Animations respect `prefers-reduced-motion`.

Jobs are never hard-deleted. "Delete" closes the role and keeps its applicants for your records.

## Architecture

```mermaid
flowchart TD
  Careers[Careers board and journal] --> Web[Next.js routes]
  Portal[Candidate portal] --> Web
  Staff[Recruiter and manager workspaces] --> Web
  Web --> Access[Session and role checks]
  Access --> Store[Store interface]
  Store --> Demo[In-memory demo]
  Store --> DB[Supabase PostgreSQL]
  Store --> Files[Private résumé storage]
  Web --> Notify[Email or webhook delivery]
```

### Hiring data

```mermaid
erDiagram
  JOBS ||--o| JOB_MANAGERS : assigns
  JOBS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o{ SCORECARDS : collects
  APPLICATIONS ||--o{ APPLICATION_EVENTS : displays
  APPLICATIONS ||--o{ APPLICATION_AUDIT : records
```

A recruiter save checks the row version read during the request. The database commits the edit, audit entries and candidate events together. If a withdrawal wins the race, the edit fails and the recruiter must refresh. Submission and scorecard logs still use separate writes.


| Layer | Choice |
| --- | --- |
| Framework | Next.js App Router (Cache Components enabled) |
| Language | TypeScript, strict mode |
| Styling | Tailwind CSS 4 with the Capitol theme tokens in `app/globals.css` |
| Database | Supabase PostgreSQL with Row-Level Security |
| Auth | Supabase Auth, admin role in `app_metadata` |

```
app/                 Pages and API route handlers
  api/               jobs, applications, auth/login, auth/logout, portal (candidate session, data, profile)
  admin/             Server-checked admin page
  journal/           "From the Desk" editorial journal (index and article pages)
components/          Careers board, job detail, admin dashboard, manager workspace, screening insights panel, theme toggle, journal cards
lib/
  articles.ts        Journal articles and reading-time helpers
  reviewer-access.ts Optional sandbox credentials shown on /login
  store.ts           Data layer: Supabase store and in-memory demo store
  validation.ts      Request parsing, allowlisted fields, size limits
  auth.ts            Session cookie helpers and role guards (recruiter, hiring manager)
  rate-limit.ts      Per-IP limiter for login and applications
  screening-insights.ts  Deterministic role alignment, interview prompts and application brief
  theme.ts           Theme preference storage key and the pre-paint script
supabase/schema.sql  Tables, constraints, indexes, RLS policies, role grants, starter jobs
supabase/seed.sql    Idempotent sample roles, applications, scorecards and interview bookings
```

All database access happens on the server. Route handlers validate input, check the caller, and then call the store. The browser never talks to Supabase directly.

If the Supabase environment variables are not set, the app runs on a seeded in-memory store. That lets you try the full product without any setup.

## Security highlights

- **HTTP-only auth cookie.** The session token lives in a `td_session` cookie marked `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Client JavaScript cannot read it.
- **Auth on every staff surface.** `/admin` and `/manager` verify the session and role on the server before rendering, and send the wrong role to the right page. Recruiter routes call `requireRecruiter`, manager routes call `requireManager` (403 for the other role). A hiring manager can only open the resume of a candidate on one of their own open roles. Draft and closed jobs return 404 to the public.
- **Anti-enumeration on duplicate applications.** Applying twice with the same email returns the same `201` response as a first application, so nobody can probe whether an email has applied. Login returns one generic message for unknown email, wrong password, and non-admin accounts.
- **Parameterized queries.** All database calls go through the Supabase client, which sends values as parameters. Search terms are also stripped to letters, numbers, and a few safe characters before they reach a filter.
- **Allowlisted input.** Request bodies are capped at 64 KB, and each handler copies only the fields it expects, so clients cannot set columns like `status` or `admin_notes` on create. URLs must be `http(s)`.
- **No sensitive fields in public responses.** Public endpoints return job data only. Applying returns just the new id. Applicant data is admin-only.
- **Row-Level Security.** Anonymous users can read open jobs and nothing else. Applicants and write access require the `admin` claim, which only the service role key can set. Visitors have no direct insert access to `applications`, so they cannot bypass the API's rate limit or read duplicate-key errors.
- **Error hygiene.** Unexpected errors are logged on the server and returned as a plain 500.
- **Rate limits and headers.** Login and applications are rate-limited per IP. Responses set `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-Content-Type-Options`.

The rate limiter keeps counters in process memory. On a multi-instance deployment, put a shared limiter in front of it.

## Local setup

You need Node.js 20.9 or newer.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. With no environment variables set, the app uses the demo data store.

### Demo staff accounts

Go to `/login` and click **One-Click Demo Recruiter** (opens `/admin`) or **One-Click Demo Hiring Manager** (opens `/manager`), or sign in manually:

| Role | Email | Password |
| --- | --- | --- |
| Recruiter | `recruiter@talentdesk.dev` (or the original `admin@talentdesk.dev` / `DemoAdmin123!`) | `DemoRecruiter123!` |
| Hiring manager | `manager@talentdesk.dev` | `DemoManager123!` |

The demo manager is assigned to Senior Frontend Engineer and Product Designer. These credentials only work against the in-memory demo store. Data resets when the server restarts. Do not deploy demo mode anywhere you would not want a public staff login.

Demo staff session cookies are signed with `AUTH_SECRET`. Outside production a missing `AUTH_SECRET` becomes a random per-process secret (sessions reset on restart); no secret is ever read from the source code.

### Demo candidate

Go to `/portal` and click **One-Click Demo Candidate Login**. It signs you in as Maya Chen (`maya.chen@example.com`), who has three applications at different stages. The button only appears on the demo store. Real candidate sign-in is the email-code flow described under [Security](#production-and-security-settings): in local demo mode the 6-digit code is printed to the server console instead of being emailed.

### Live Demo & Reviewer Credentials

Evaluators can try every surface of a Supabase-backed deployment with these sandbox accounts. They hold the sample roles and applications from [supabase/seed.sql](supabase/seed.sql).

| Role | Sign in at | Email | Password | Opens |
| --- | --- | --- | --- | --- |
| Recruiter | `/login` | `recruiter.review@talentdesk.demo` | `ReviewTalentDesk2026!` | `/admin` |
| Hiring Manager | `/login` | `manager.review@talentdesk.demo` | `ReviewTalentDesk2026!` | `/manager` |
| Candidate (OTP portal) | `/portal` | Any email you can read, such as the one you apply with | One-time 6-digit code sent to that email | `/portal` |

The hiring manager sees six of the ten seeded roles and the candidates in the interview stages. The seeded candidate addresses use `example.com` and cannot receive mail, so to try the candidate portal apply to any open role with your own email, then request a code on `/portal`.

To show the sandbox panel on `/login`, set these in `.env.local` or your host's environment:

```
NEXT_PUBLIC_SHOW_REVIEWER_ACCESS=true
NEXT_PUBLIC_REVIEWER_PASSWORD=ReviewTalentDesk2026!
```

`NEXT_PUBLIC_REVIEWER_PASSWORD` is optional and defaults to the value above. The panel lists both accounts and has **Use Recruiter** and **Use Hiring Manager** buttons that fill the email and password fields. Anything `NEXT_PUBLIC_` is visible to every visitor, so only enable it on a sandbox project and never reuse a real password.

The accounts must exist in Supabase Authentication with the same password, and each needs its role (see step 4 under [Use Supabase](#use-supabase)):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"recruiter"}'
where email = 'recruiter.review@talentdesk.demo';

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"hiring_manager"}'
where email = 'manager.review@talentdesk.demo';
```

### Production and security settings

Production (`NODE_ENV=production`) fails closed. The server refuses to run, and every request returns a 500 with the reason in the server log, unless one of these is true:

- **Supabase is configured** (all three variables) and `CANDIDATE_SESSION_SECRET` is a random string of at least 32 characters, and a code delivery channel is set (below).
- **Demo mode is on purpose**: `TALENTDESK_DEMO_MODE=true` with strong `AUTH_SECRET` and `CANDIDATE_SESSION_SECRET` (32+ random characters each). This serves the public in-memory demo and its logins; use it for previews only.

With demo mode off, the One-Click Demo buttons are not rendered, `/api/auth/demo` returns 404, and the built-in demo passwords are rejected by `/api/auth/login`.

Candidate sign-in (`/portal` and `/status`) uses a one-time code:

1. `POST /api/portal/otp` with `{ "email" }` emails a 6-digit code. The response is the same whether or not the email has applied.
2. `POST /api/portal/session` with `{ "email", "code" }` starts the session. A code is hashed (HMAC) at rest, lives 10 minutes, works once, and locks after 5 wrong tries. Requests are rate limited per IP and per email. The limiter is in-memory per process, so put a shared limiter in front of multi-instance deployments.

Deliver the codes with one of:

| Variable | Purpose |
| --- | --- |
| `OTP_WEBHOOK_URL` (+ optional `OTP_WEBHOOK_SECRET`) | `https` endpoint that receives `{ type, to, code, expires_in_minutes, subject, text }` with `Authorization: Bearer <secret>` |
| `SMTP_FROM` plus `SMTP_URL` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) | Send the email over SMTP |

### Notifications

`lib/notifications.ts` sends a notification when an application is received, when an interview is scheduled and when the stage changes. Each action produces one event, and every configured channel receives it:

| Variable | Purpose |
| --- | --- |
| `NOTIFY_WEBHOOK_URL` (+ optional `NOTIFY_WEBHOOK_SECRET`) | `https` endpoint that receives `{ type, application, from_status?, to_status?, interview?, occurred_at, messages }` with `Authorization: Bearer <secret>`. `type` is `application_received`, `interview_scheduled` or `stage_changed`. `messages` holds the rendered emails, which is empty for internal stage moves the candidate can't see. |
| `SMTP_FROM` plus `SMTP_URL` or `SMTP_HOST` | The same SMTP settings used for sign-in codes email the candidate (and the interviewer for a booking). Set `NOTIFY_EMAIL=false` to keep SMTP for sign-in codes only. |

With neither configured, each notification is logged as a no-op (event type and application id only). Delivery failures are logged and never fail the request that triggered them. To add a channel, implement `NotificationChannel` and return it from `configuredChannels()`.

Other protections:

- **CSRF.** `proxy.ts` rejects any `POST`, `PATCH`, `PUT` or `DELETE` under `/api/` whose `Origin` (or, if absent, `Referer`) is not this site. Requests with neither header are rejected. Add extra trusted origins, such as a `www` alias, to `TALENTDESK_ALLOWED_ORIGINS` (comma separated).
- **Object-level access.** Hiring managers only reach candidates on their own open roles (resume, workspace and scorecard); candidates only see and withdraw their own applications. Anything else returns 404.
- **Resumes** live in a private storage bucket and are streamed through `/api/applications/[id]/resume` after an authorization check. Uploads must start with a real `%PDF-1.x`/`%PDF-2.x` header (or a zip header for `.docx`), filenames are stripped of paths, control and bidi characters, and only PDFs may render inline.

### Use Supabase

**Upgrade order** — Apply the updated `supabase/schema.sql` before deploying this server. It installs `apply_hiring_change` for the service role. Recruiter edits and candidate withdrawals now save history and timeline entries in the same transaction. On a conflict refresh the application before retrying. A withdrawn application cannot be reopened through this workflow.

`tests/hiring.sql` creates stub roles and schemas for CI. Only run it in an empty disposable PostgreSQL instance, never in your Supabase project.

1. Create a Supabase project.
2. Open the SQL editor and run [supabase/schema.sql](supabase/schema.sql). It is safe to re-run.
3. Copy `.env.example` to `.env.local` and fill in your project values:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```

   The service role key is server-only. Never prefix it with `NEXT_PUBLIC_`.
4. Create users under Authentication, then grant each a role (`recruiter` or `hiring_manager`; the original `admin` still works and counts as a recruiter):

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"recruiter"}'
   where email = 'you@company.com';

   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"hiring_manager"}'
   where email = 'manager@company.com';
   ```

   Then assign the manager to a role with the job form's **Hiring manager email** field. Re-running `schema.sql` on an existing database renames the old stages (`reviewing` to `recruiter_review`, `interview` to `interview_scheduled`, `offer` to `offer_sent`).

5. Optional sample data: run [supabase/seed.sql](supabase/seed.sql) in the SQL editor after the schema. It adds ten open roles across Engineering, Product, Design, Legal & Compliance and Operations, assigns six of them to `manager.review@talentdesk.demo`, and loads ten applications across the pipeline with scorecards and interview bookings. It skips rows that already exist, so it is safe to re-run.
6. Restart the dev server and sign in with that user. The demo buttons will not work in this mode.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build and type check (downloads the Google Fonts) |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest suite (config, candidate sign-in, access control, CSRF and rate limits, ATS workflows, screening insights) |

Vitest uses the in-memory store. CI also runs lint, TypeScript, a production build and a separate transaction test against disposable PostgreSQL on pull requests and pushes to main.

## API

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/jobs` | Public (open jobs); recruiter with `?status=` | List jobs (recruiters also get `hiring_manager_email`) |
| `GET /api/jobs/:idOrSlug` | Public (open jobs); recruiter sees all | Read one job |
| `POST /api/jobs` | Recruiter | Create a job |
| `PATCH /api/jobs/:id` | Recruiter | Update a job, including its hiring manager |
| `DELETE /api/jobs/:id` | Recruiter | Close a job |
| `POST /api/applications` | Public, rate-limited | Submit an application |
| `GET /api/applications` | Recruiter | List applicants (`?q=` searches name, email, skills and notes; `status`, `job_id`, `recommendation`, `queue=review\|feedback\|offers` filter; `sort=created_at\|status\|rating` with `dir=asc\|desc`) |
| `GET /api/applications/export` | Recruiter | Same filters and sort as the list, returned as a CSV download of every match (up to 5,000 rows) |
| `GET /api/applications/compare?ids=a,b,c` | Recruiter | Details and scorecards for two or three applicants, in the order requested |
| `GET /api/applications/queues` | Recruiter | Counts for the Action Required bar |
| `GET /api/analytics` | Recruiter | Stage conversion, average time in stage and open role progress |
| `GET /api/applications/:id` | Recruiter | Candidate detail with scorecards and audit log; the job includes its `requirements` |
| `PATCH /api/applications/:id` | Recruiter | Update stage, internal notes or the `interview` booking (`scheduled_at` with timezone, `format`, `interviewer_email`, optional `meeting_link` and `notes`; only for `interview_scheduled`) |
| `GET /api/manager` | Hiring manager | Assigned open roles (with their `requirements`) and reviewable candidates |
| `PUT /api/manager/applications/:id/scorecard` | Hiring manager | Submit or update a scorecard |
| `POST /api/auth/login` | Public, rate-limited | Sign in (returns the user's role) |
| `POST /api/auth/demo` | Demo mode only | One-click demo staff login (404 otherwise) |
| `POST /api/portal/otp` | Public, rate-limited | Email a 6-digit sign-in code to a candidate |
| `POST /api/portal/session` | Public, rate-limited | Verify the code and start a candidate session |
| `GET /api/status` | Signed-in candidate | Role titles, stages and dates for your own applications |
| `POST /api/auth/logout` | Public | Clear the session cookie |
