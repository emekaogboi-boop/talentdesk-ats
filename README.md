# TalentDesk

TalentDesk is a small applicant tracking system. Candidates browse open roles and apply from a public careers page. Recruiters sign in to an admin dashboard, manage job postings, and move applicants through a hiring pipeline.

## What it does

**Candidates**
- Browse open roles and filter by department or location.
- Read the full role (summary, description, requirements, salary range).
- Apply with a name, email, an optional PDF resume (drag and drop, up to 5 MB), LinkedIn and GitHub / portfolio links, and a cover note.
- Check the review stage of your applications at `/status` using the email you applied with. The lookup returns only role titles, stages and dates.
- Sign in to the candidate portal at `/portal` with the email you applied with. It shows each application with a simplified status, the next expected step, a communication history, and a **Withdraw application** button (`PATCH /api/applications/[id]` with `{"status":"withdrawn"}`). The **My Profile** tab stores reusable contact details, a skills summary, and communication/privacy preferences. Internal statuses and recruiter notes are never sent to the portal: `lib/candidate-portal.ts` is the single place that maps them to candidate-facing wording.

**Recruiters** (`/admin`)
- An **Action Required** bar at the top of the dashboard counts *New Applications Awaiting Review*, *Pending Manager Feedback* (manager review or interview completed, with no scorecard yet) and *Offers Awaiting Decision* (offer pending or sent). Click a card to filter the applicant list to that queue.
- Create, edit, publish, close, and reopen jobs. Drafts stay hidden from the public. A job can name a **hiring manager** by email; that assignment is internal and never appears on public job data.
- Review applicants with search, status and job filters, and pagination. Open **View details** for the candidate drawer: contact info, resume preview/download, the hiring managers' scorecards, **Internal recruiter notes** (never sent to `/portal` or to hiring managers) and an **Audit & stage history** log of every stage change, note edit, scorecard and withdrawal.
- Move applicants through `new`, `screening`, `recruiter_review`, `manager_review`, `shortlisted`, `interview_scheduled`, `interview_completed`, `offer_pending`, `offer_sent`, `hired` and `rejected`. Candidates can also move themselves to `withdrawn`.
- Track open roles, total applicants, and scheduled interviews on the dashboard.

**Hiring managers** (`/manager`)
- See only the open roles assigned to them and the candidates in `manager_review`, `shortlisted`, `interview_scheduled` or `interview_completed` for those roles. They never see recruiter notes, the audit log, other managers' scorecards, or candidates on other roles.
- Use the standardized interview questions (`lib/interview-questions.ts`) and fill in a structured scorecard: 1-5 ratings for Technical / Role Skill, Communication and Problem Solving, a Strong Hire / Hire / No Hire recommendation, and summary feedback. One scorecard per manager per candidate; resubmitting updates it. It shows up in the recruiter's candidate drawer right away.

Internal stages map to the simplified candidate labels in one place, `lib/candidate-portal.ts`: `new` is "Application received"; `screening`, `recruiter_review`, `manager_review` and `shortlisted` are "In review"; `interview_scheduled`, `interview_completed` and `offer_pending` are "Interview stage"; `offer_sent` is "Offer stage". `/portal` and `/status` only ever return those labels. Moving between two stages that look the same to the candidate adds no timeline entry.

Jobs are never hard-deleted. "Delete" closes the role and keeps its applicants for your records.

## Architecture

| Layer | Choice |
| --- | --- |
| Framework | Next.js App Router (Cache Components enabled) |
| Language | TypeScript, strict mode |
| Styling | Tailwind CSS 4 |
| Database | Supabase PostgreSQL with Row-Level Security |
| Auth | Supabase Auth, admin role in `app_metadata` |

```
app/                 Pages and API route handlers
  api/               jobs, applications, auth/login, auth/logout, portal (candidate session, data, profile)
  admin/             Server-checked admin page
components/          Careers board, job detail, admin dashboard
lib/
  store.ts           Data layer: Supabase store and in-memory demo store
  validation.ts      Request parsing, allowlisted fields, size limits
  auth.ts            Session cookie helpers and role guards (recruiter, hiring manager)
  rate-limit.ts      Per-IP limiter for login and applications
supabase/schema.sql  Tables, constraints, indexes, RLS policies, seed data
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
npm install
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

Demo staff session cookies use `AUTH_SECRET`, then `JWT_SECRET`, when either is configured. A built-in fallback keeps demo login working without those environment variables; set a strong secret for deployments where demo mode is enabled.

### Demo candidate

Go to `/portal` and click **One-Click Demo Candidate Login**. It signs you in as Maya Chen (`maya.chen@example.com`), who has three applications at different stages. The button only appears on the demo store. Set `CANDIDATE_SESSION_SECRET` in production so portal sessions survive restarts; without it a random per-process secret is used. Portal sign-in proves you know the email, like `/status`; add a magic link or one-time code before using it with real candidate data.

### Use Supabase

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

5. Restart the dev server and sign in with that user. The demo buttons will not work in this mode.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build and type check |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |

## API

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/jobs` | Public (open jobs); recruiter with `?status=` | List jobs (recruiters also get `hiring_manager_email`) |
| `GET /api/jobs/:idOrSlug` | Public (open jobs); recruiter sees all | Read one job |
| `POST /api/jobs` | Recruiter | Create a job |
| `PATCH /api/jobs/:id` | Recruiter | Update a job, including its hiring manager |
| `DELETE /api/jobs/:id` | Recruiter | Close a job |
| `POST /api/applications` | Public, rate-limited | Submit an application |
| `GET /api/applications` | Recruiter | List applicants (`?queue=review\|feedback\|offers` filters to an Action Required queue) |
| `GET /api/applications/queues` | Recruiter | Counts for the Action Required bar |
| `GET /api/applications/:id` | Recruiter | Candidate detail with scorecards and audit log |
| `PATCH /api/applications/:id` | Recruiter | Update stage or internal notes |
| `GET /api/manager` | Hiring manager | Assigned open roles and reviewable candidates |
| `PUT /api/manager/applications/:id/scorecard` | Hiring manager | Submit or update a scorecard |
| `POST /api/auth/login` | Public, rate-limited | Sign in (returns the user's role) |
| `POST /api/auth/logout` | Public | Clear the session cookie |
