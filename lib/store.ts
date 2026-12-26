import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { assertRuntimeConfig, authSecret, isProduction } from "./config";
import { getAnonClient, getServiceClient, isSupabaseConfigured } from "./supabase";
import { slugify } from "./validation";
import {
  canWithdraw,
  interviewEventText,
  isCandidateVisibleChange,
  statusEventText,
  toCandidateApplication,
  toCandidateStatus,
} from "./candidate-portal";
import { averageRating, defaultDirection, matchesSearch, sortApplications } from "./pipeline";
import {
  ACTION_QUEUES,
  ACTION_QUEUE_STATUSES,
  APPLICATION_STATUSES,
  INTERVIEW_FORMAT_LABELS,
  MANAGER_VISIBLE_STATUSES,
  RECOMMENDATION_LABELS,
  RESUME_MIME_TYPES,
  resumeExtension,
} from "./types";
import type {
  ActionCounts,
  ActionQueue,
  AnalyticsInput,
  Application,
  ApplicationDetail,
  ApplicationListQuery,
  ApplicationStatus,
  ApplicationWithJob,
  AuditAction,
  AuditEntry,
  CandidateApplication,
  CandidateEventKind,
  CandidateProfile,
  CandidateTimelineEvent,
  UpdateCandidateProfilePayload,
  CreateApplicationPayload,
  CreateJobPayload,
  InterviewDetails,
  Job,
  JobListQuery,
  JobStatus,
  ManagerCandidate,
  ManagerWorkspaceData,
  PublicApplicationStatus,
  ResumeFile,
  Scorecard,
  ScorecardPayload,
  StaffJob,
  StaffRole,
  StaffUser,
  UpdateApplicationPayload,
  UpdateJobPayload,
} from "./types";

interface DemoAccount extends StaffUser {
  password: string;
}

// The first recruiter keeps the original demo login so existing bookmarks and docs still work.
const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: "admin@talentdesk.dev", password: "DemoAdmin123!", name: "Rachel Nguyen", role: "recruiter" },
  { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!", name: "Rachel Nguyen", role: "recruiter" },
  { email: "manager@talentdesk.dev", password: "DemoManager123!", name: "Marcus Hale", role: "hiring_manager" },
];

export const DEMO_ADMIN_EMAIL = DEMO_ACCOUNTS[0].email;
const DEMO_MANAGER_EMAIL = "manager@talentdesk.dev";

// The one-click demo logins. They stay on the server so the credentials never ship in client code.
export function demoCredentials(role: StaffRole): { email: string; password: string } {
  const email = role === "recruiter" ? "recruiter@talentdesk.dev" : DEMO_MANAGER_EMAIL;
  const account = DEMO_ACCOUNTS.find((a) => a.email === email) as DemoAccount;
  return { email: account.email, password: account.password };
}

export function isDemoCredential(email: string, password: string): boolean {
  let match = false;
  for (const account of DEMO_ACCOUNTS) {
    if (safeEqual(email.toLowerCase(), account.email) && safeEqual(password, account.password)) match = true;
  }
  return match;
}
// Seeded with several applications at different stages for portal demos.
export const DEMO_CANDIDATE_EMAIL = "maya.chen@example.com";
const DEMO_CANDIDATE_NAME = "Maya Chen";

export type StoreErrorCode = "conflict" | "job_unavailable";

export class StoreError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface StaffSession {
  token: string;
  // Seconds until the token stops working.
  expiresIn: number;
  user: StaffUser;
}

export type AdminJobListQuery = JobListQuery & { status?: JobStatus | "all" };

export interface UpdatedApplication {
  application: ApplicationWithJob;
  previous_status: ApplicationStatus;
}

export interface Store {
  readonly mode: "supabase" | "demo";

  signIn(email: string, password: string): Promise<StaffSession | null>;
  verifySession(token: string): Promise<StaffUser | null>;

  // Defaults to open jobs only; pass a status (or "all") for admin views.
  // listJobs and getJob return the public shape, without the hiring manager assignment.
  listJobs(query?: AdminJobListQuery): Promise<Job[]>;
  listStaffJobs(query?: AdminJobListQuery): Promise<StaffJob[]>;
  getJob(idOrSlug: string, options?: { includeUnpublished?: boolean }): Promise<Job | null>;
  createJob(payload: CreateJobPayload): Promise<StaffJob>;
  updateJob(id: string, payload: UpdateJobPayload): Promise<StaffJob | null>;
  closeJob(id: string): Promise<StaffJob | null>;

  createApplication(payload: CreateApplicationPayload, resume?: ResumeFile): Promise<{ id: string }>;
  listApplications(
    query: ApplicationListQuery & { page: number; page_size: number },
  ): Promise<{ data: ApplicationWithJob[]; total: number }>;
  // Application plus its scorecards and audit log, for the recruiter's candidate drawer.
  getApplicationDetail(id: string): Promise<ApplicationDetail | null>;
  // Changing the stage, the internal notes or the interview booking is recorded in the audit log under the actor.
  // Interview details are only accepted while the application is (or is being moved) in interview_scheduled:
  // otherwise a "conflict" StoreError is thrown. Moving into that stage without details clears an older booking.
  updateApplication(id: string, payload: UpdateApplicationPayload, actor: StaffUser): Promise<UpdatedApplication | null>;
  countActionQueues(): Promise<ActionCounts>;
  // The minimum data the analytics panel needs: applications, jobs and every recorded stage change.
  getAnalyticsInput(): Promise<AnalyticsInput>;
  getResume(applicationId: string): Promise<ResumeFile | null>;
  // Public lookup: exposes only role title, stage and dates for the given (lowercase) email.
  lookupStatus(email: string): Promise<PublicApplicationStatus[]>;

  // Hiring manager workspace: open roles assigned to them and the candidates in manager-visible stages.
  getManagerWorkspace(manager: StaffUser): Promise<ManagerWorkspaceData>;
  // True when the application belongs to an open role assigned to this manager and is in a manager-visible stage.
  canManagerAccess(applicationId: string, managerEmail: string): Promise<boolean>;
  // Creates or replaces this reviewer's scorecard. Returns null when the manager can't access the application.
  saveScorecard(applicationId: string, reviewer: StaffUser, payload: ScorecardPayload): Promise<Scorecard | null>;

  // Candidate portal. Every method takes the signed-in candidate's lowercase email and
  // returns only the candidate-facing shapes (no admin notes, no raw internal status).
  listCandidateApplications(email: string): Promise<CandidateApplication[]>;
  // Returns null when the application doesn't exist or belongs to someone else.
  // Throws a "conflict" StoreError when its stage no longer allows withdrawing.
  withdrawApplication(id: string, email: string): Promise<CandidateApplication | null>;
  getCandidateProfile(email: string): Promise<CandidateProfile>;
  saveCandidateProfile(email: string, patch: UpdateCandidateProfilePayload): Promise<CandidateProfile>;

  // Sign-in codes. Only the hash is stored; issuing a new code invalidates any earlier one for the email.
  issueCandidateOtp(email: string, codeHash: string, expiresAt: Date): Promise<void>;
  // Counts the attempt, then checks the hash. A code works once, expires, and locks after OTP_MAX_ATTEMPTS tries.
  verifyCandidateOtp(email: string, codeHash: string): Promise<OtpResult>;
}

export type OtpResult = "ok" | "invalid" | "locked";

export const OTP_MAX_ATTEMPTS = 5;

const WITHDRAWABLE_STATUSES = APPLICATION_STATUSES.filter(canWithdraw);

// Used until the candidate saves their own profile: starts from their latest application.
function defaultProfile(email: string, latest: Application | null): CandidateProfile {
  return {
    email,
    full_name: latest?.full_name ?? "",
    phone: latest?.phone ?? null,
    location: latest?.location ?? null,
    skills_summary: latest?.skills_summary ?? null,
    linkedin_url: latest?.linkedin_url ?? null,
    github_url: latest?.github_url ?? null,
    email_updates: true,
    sms_updates: false,
    talent_pool: false,
    updated_at: null,
  };
}

function mergeProfile(current: CandidateProfile, patch: UpdateCandidateProfilePayload): CandidateProfile {
  return { ...current, ...patch, updated_at: new Date().toISOString() };
}

const WITHDRAW_CONFLICT = "This application can no longer be withdrawn";
const INTERVIEW_STAGE_CONFLICT = "Interview details can only be saved for an application in the Interview scheduled stage";

type InterviewColumns = Pick<
  Application,
  "interview_at" | "interview_format" | "interviewer_email" | "interview_link" | "interview_notes"
>;

// Passing null clears the booking.
function interviewColumns(interview: InterviewDetails | null): InterviewColumns {
  return {
    interview_at: interview?.scheduled_at ?? null,
    interview_format: interview?.format ?? null,
    interviewer_email: interview?.interviewer_email ?? null,
    interview_link: interview?.meeting_link ?? null,
    interview_notes: interview?.notes ?? null,
  };
}

function interviewAuditDetail(interview: InterviewDetails): string {
  return `${INTERVIEW_FORMAT_LABELS[interview.format]} on ${new Date(interview.scheduled_at).toUTCString()} with ${interview.interviewer_email}`;
}

// A booking is replaced, or cleared when the application re-enters the stage without new details.
function interviewChange(
  payload: Pick<UpdateApplicationPayload, "status" | "interview">,
  previous: ApplicationStatus,
): InterviewColumns | null {
  if (payload.interview) return interviewColumns(payload.interview);
  if (payload.status === "interview_scheduled" && previous !== "interview_scheduled") return interviewColumns(null);
  return null;
}

function assertInterviewStage(payload: UpdateApplicationPayload, previous: ApplicationStatus) {
  if (previous === "withdrawn" && (payload.interview || (payload.status && payload.status !== previous))) {
    throw new StoreError("conflict", "This application has been withdrawn.");
  }
  if (payload.interview && (payload.status ?? previous) !== "interview_scheduled") {
    throw new StoreError("conflict", INTERVIEW_STAGE_CONFLICT);
  }
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function jobSortKey(job: Job): string {
  return job.published_at ?? "";
}

function inQueue(app: Pick<Application, "status" | "scorecard_count">, queue: ActionQueue): boolean {
  if (!ACTION_QUEUE_STATUSES[queue].includes(app.status)) return false;
  // Feedback is only pending until a manager has filed a scorecard.
  return queue !== "feedback" || app.scorecard_count === 0;
}

function toManagerCandidate(app: Application, jobTitle: string, myScorecard: Scorecard | null): ManagerCandidate {
  return {
    id: app.id,
    job_id: app.job_id,
    job_title: jobTitle,
    full_name: app.full_name,
    email: app.email,
    location: app.location,
    skills_summary: app.skills_summary,
    availability: app.availability,
    cover_letter: app.cover_letter,
    linkedin_url: app.linkedin_url,
    github_url: app.github_url,
    has_resume: Boolean(app.resume_path),
    resume_filename: app.resume_filename,
    status: app.status,
    applied_at: app.created_at,
    my_scorecard: myScorecard,
  };
}

function toScorecardRow(
  applicationId: string,
  reviewer: StaffUser,
  payload: ScorecardPayload,
): Omit<Scorecard, "id" | "created_at" | "updated_at"> {
  return {
    application_id: applicationId,
    reviewer_email: reviewer.email,
    reviewer_name: reviewer.name,
    ...payload,
  };
}

function scorecardAuditDetail(payload: ScorecardPayload): string {
  return `${RECOMMENDATION_LABELS[payload.recommendation]} (technical ${payload.technical}, communication ${payload.communication}, problem solving ${payload.problem_solving})`;
}

// Supabase users carry their role in app_metadata. "admin" is the original recruiter role.
function staffRole(raw: unknown): StaffRole | null {
  if (raw === "admin" || raw === "recruiter") return "recruiter";
  if (raw === "hiring_manager") return "hiring_manager";
  return null;
}

function staffFromAuthUser(user: { email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> }, fallbackEmail: string): StaffUser | null {
  const role = staffRole(user.app_metadata?.role);
  if (!role) return null;
  const email = (user.email ?? fallbackEmail).toLowerCase();
  const fullName = user.user_metadata?.full_name;
  return { email, role, name: typeof fullName === "string" && fullName ? fullName : email.split("@")[0] };
}

// Demo store

const SESSION_SECONDS = 60 * 60 * 8;

function sessionSecret(): Buffer {
  return Buffer.from(authSecret());
}

interface DemoOtp {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  consumed: boolean;
}

interface DemoState {
  jobs: Job[];
  // job id -> hiring manager email
  jobManagers: Map<string, string>;
  applications: Application[];
  // Candidate-visible history only. Never write internal notes here.
  events: (CandidateTimelineEvent & { application_id: string })[];
  scorecards: Scorecard[];
  // Internal audit log, newest appended last. Never shown to candidates.
  audit: AuditEntry[];
  profiles: Map<string, CandidateProfile>;
  resumes: Map<string, ResumeFile>;
  // Latest sign-in code per candidate email.
  otps: Map<string, DemoOtp>;
  sessionSecret: Buffer;
}

declare global {
  var __talentdeskDemo: DemoState | undefined;
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

// A tiny one-page PDF so the demo store has a resume admins can preview.
function buildDemoPdf(title: string, subtitle: string): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, "\\$&");
  const stream = `BT /F1 24 Tf 72 720 Td (${esc(title)}) Tj /F1 12 Tf 0 -28 Td (${esc(subtitle)}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

function seedDemoState(): DemoState {
  const job = (
    slug: string,
    title: string,
    department: string,
    location: string,
    work_mode: Job["work_mode"],
    summary: string,
    description: string,
    requirements: string[],
    salary: [number, number],
    status: JobStatus,
    publishedDaysAgo: number | null,
  ): Job => ({
    id: randomUUID(),
    slug,
    title,
    department,
    location,
    employment_type: "full_time",
    work_mode,
    summary,
    description,
    requirements,
    salary_min: salary[0],
    salary_max: salary[1],
    salary_currency: "USD",
    status,
    published_at: publishedDaysAgo === null ? null : daysAgo(publishedDaysAgo),
    created_at: daysAgo((publishedDaysAgo ?? 1) + 1),
    updated_at: daysAgo(publishedDaysAgo ?? 1),
  });

  const jobs: Job[] = [
    job(
      "senior-frontend-engineer",
      "Senior Frontend Engineer",
      "Engineering",
      "Austin, TX",
      "hybrid",
      "Build the interfaces our customers use every day.",
      "You will own large parts of our React and Next.js codebase, work closely with design, and mentor engineers on the team.",
      [
        "5+ years building production web apps",
        "Strong TypeScript and React skills",
        "Experience with accessibility and performance work",
        "Clear written communication",
      ],
      [130000, 170000],
      "open",
      6,
    ),
    job(
      "product-designer",
      "Product Designer",
      "Design",
      "Remote (US)",
      "remote",
      "Shape how people experience our product from first sketch to shipped feature.",
      "You will run discovery, prototype flows, and partner with engineers to ship polished work. You will also help evolve our design system.",
      [
        "3+ years designing web or mobile products",
        "A portfolio showing end-to-end product thinking",
        "Fluent in Figma and design systems",
        "Comfortable working directly with engineers",
      ],
      [95000, 125000],
      "open",
      4,
    ),
    job(
      "customer-success-manager",
      "Customer Success Manager",
      "Customer Success",
      "New York, NY",
      "onsite",
      "Help our customers get real value and stay with us.",
      "You will manage a book of accounts, run onboarding and quarterly reviews, and feed what you learn back to product and sales.",
      [
        "2+ years in customer success or account management",
        "Comfortable presenting to customer stakeholders",
        "Good judgment on when to escalate",
        "Experience with a CRM such as HubSpot or Salesforce",
      ],
      [70000, 90000],
      "open",
      2,
    ),
    job(
      "data-analyst",
      "Data Analyst",
      "Operations",
      "Chicago, IL",
      "hybrid",
      "Turn product and sales data into decisions.",
      "Draft role, not yet visible to candidates.",
      ["SQL fluency", "Experience with a BI tool"],
      [85000, 105000],
      "draft",
      null,
    ),
    job(
      "operations-coordinator",
      "Operations Coordinator",
      "Operations",
      "Austin, TX",
      "onsite",
      "Keep the office and the team running smoothly.",
      "This role has been filled.",
      ["2+ years in an operations or admin role"],
      [50000, 62000],
      "closed",
      40,
    ),
  ];

  const applicant = (
    jobIndex: number,
    full_name: string,
    email: string,
    status: Application["status"],
    days: number,
    extras: Partial<Application> = {},
  ): Application => ({
    id: randomUUID(),
    job_id: jobs[jobIndex].id,
    full_name,
    email,
    phone: null,
    location: null,
    skills_summary: null,
    availability: null,
    work_authorization: null,
    work_setup_answer: null,
    resume_url: null,
    resume_path: null,
    resume_filename: null,
    resume_size: null,
    linkedin_url: null,
    github_url: null,
    cover_letter: null,
    status,
    admin_notes: null,
    scorecard_count: 0,
    scorecard_average: null,
    scorecard_recommendation: null,
    ...interviewColumns(null),
    created_at: daysAgo(days),
    updated_at: daysAgo(days),
    ...extras,
  });

  const applications: Application[] = [
    applicant(0, "Maya Chen", "maya.chen@example.com", "interview_scheduled", 5, {
      phone: "+1 512 555 0142",
      linkedin_url: "https://www.linkedin.com/in/example-maya-chen",
      github_url: "https://github.com/example-maya-chen",
      cover_letter: "I have spent six years building design-system-heavy React apps and would love to bring that here.",
      skills_summary: "Design systems, React, TypeScript, accessibility, Figma.",
      admin_notes: "Strong portfolio. Technical screen booked for Friday.",
      ...interviewColumns({
        scheduled_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        format: "video",
        interviewer_email: DEMO_MANAGER_EMAIL,
        meeting_link: "https://meet.example.com/talentdesk-technical-screen",
        notes: "Technical screen, about 60 minutes. Have a laptop with an editor ready for a short pairing exercise.",
      }),
    }),
    applicant(0, "Daniel Okafor", "daniel.okafor@example.com", "new", 1, {
      resume_url: "https://example.com/resumes/daniel-okafor.pdf",
    }),
    applicant(1, "Sofia Alvarez", "sofia.alvarez@example.com", "recruiter_review", 3, {
      linkedin_url: "https://www.linkedin.com/in/example-sofia-alvarez",
    }),
    applicant(2, "Liam Walsh", "liam.walsh@example.com", "rejected", 2, {
      admin_notes: "Not enough account management experience.",
    }),
    applicant(4, "Priya Nair", "priya.nair@example.com", "hired", 30),
    applicant(1, DEMO_CANDIDATE_NAME, DEMO_CANDIDATE_EMAIL, "recruiter_review", 12, {
      location: "Austin, TX",
      skills_summary: "Design systems, React, TypeScript, accessibility, Figma.",
      updated_at: daysAgo(7),
    }),
    applicant(4, DEMO_CANDIDATE_NAME, DEMO_CANDIDATE_EMAIL, "rejected", 40, {
      admin_notes: "Internal: salary expectations well above the band. Do not share.",
      updated_at: daysAgo(33),
    }),
    applicant(2, "Chloe Dubois", "chloe.dubois@example.com", "new", 0.5, {
      skills_summary: "Four years in SaaS account management, HubSpot certified.",
    }),
    applicant(0, "Ravi Menon", "ravi.menon@example.com", "screening", 2, {
      location: "Dallas, TX",
      skills_summary: "React, Next.js, performance budgets, Playwright.",
      admin_notes: "Phone screen done, salary expectations fit the band.",
    }),
    applicant(0, "Amara Obi", "amara.obi@example.com", "manager_review", 4, {
      location: "Austin, TX",
      skills_summary: "TypeScript, design systems, mentoring, WCAG audits.",
      cover_letter: "I led the accessibility overhaul of a 300-component library and would like to do the same for your product.",
      github_url: "https://github.com/example-amara-obi",
      admin_notes: "Strongest technical screen this month. Sent to Marcus for a look.",
    }),
    applicant(0, "Tomás Rivera", "tomas.rivera@example.com", "shortlisted", 6, {
      location: "Remote (US)",
      skills_summary: "React, GraphQL, Storybook, testing strategy.",
      availability: "Four weeks notice",
    }),
    applicant(1, "Hannah Park", "hannah.park@example.com", "interview_completed", 9, {
      location: "Seattle, WA",
      skills_summary: "Product design, prototyping, design ops.",
      linkedin_url: "https://www.linkedin.com/in/example-hannah-park",
      admin_notes: "Panel interview went well. Waiting on Marcus's scorecard.",
    }),
    applicant(0, "Elena Petrova", "elena.petrova@example.com", "offer_pending", 14, {
      location: "Austin, TX",
      skills_summary: "Staff-level frontend, micro-frontends, mentoring.",
      admin_notes: "Offer approved at the top of the band, pending finance sign-off.",
    }),
    applicant(2, "James Whitfield", "james.whitfield@example.com", "offer_sent", 18, {
      location: "New York, NY",
      skills_summary: "Enterprise customer success, renewals, Salesforce.",
      admin_notes: "Verbal yes. Candidate is reviewing the written offer.",
    }),
  ];
  Object.assign(applications[0], {
    location: "Austin, TX",
    updated_at: daysAgo(2),
  });

  const events: DemoState["events"] = [];
  const audit: AuditEntry[] = [];
  const addEvent = (
    app: Application,
    kind: CandidateEventKind,
    title: string,
    body: string | null,
    at: string,
  ) => events.push({ id: randomUUID(), application_id: app.id, kind, title, body, created_at: at });
  const addAudit = (
    app: Application,
    action: AuditAction,
    actor: Pick<AuditEntry, "actor_name" | "actor_role">,
    at: string,
    extra: Partial<Pick<AuditEntry, "from_status" | "to_status" | "detail">> = {},
  ) =>
    audit.push({
      id: randomUUID(),
      application_id: app.id,
      action,
      ...actor,
      from_status: null,
      to_status: null,
      detail: null,
      ...extra,
      created_at: at,
    });
  const recruiter = { actor_name: "Rachel Nguyen", actor_role: "recruiter" } as const;

  for (const app of applications) {
    addEvent(app, "submitted", "Application submitted", "We've received your application.", app.created_at);
    addAudit(app, "application_submitted", { actor_name: app.full_name, actor_role: "candidate" }, app.created_at);
    if (app.status === "new") continue;
    const stagedAt =
      app.updated_at > app.created_at ? app.updated_at : new Date(Date.parse(app.created_at) + 3_600_000).toISOString();
    app.updated_at = stagedAt;
    const { title, body } = statusEventText(app.status);
    addEvent(app, "status", title, body, stagedAt);
    // Rejected and withdrawn applications went through review first; show the main hops.
    if (app.status !== "withdrawn") {
      addAudit(app, "stage_changed", recruiter, new Date(Date.parse(stagedAt) - 1000).toISOString(), {
        from_status: "new",
        to_status: "screening",
      });
      if (app.status !== "screening") {
        addAudit(app, "stage_changed", recruiter, stagedAt, { from_status: "screening", to_status: app.status });
      }
    }
    if (app.admin_notes) {
      addAudit(app, "notes_updated", recruiter, stagedAt, { detail: "Internal notes updated" });
    }
  }
  addEvent(
    applications[0],
    "status",
    "In review",
    "Someone on the hiring team is reading through your application.",
    daysAgo(4),
  );
  addEvent(
    applications[0],
    "message",
    "Message from the recruiting team",
    "Thanks for the great conversation. We'd like to book your technical screen for Friday. Please reply with a time that suits you.",
    daysAgo(1.9),
  );
  const mayaInterview = interviewEventText("video");
  addEvent(applications[0], "message", mayaInterview.title, mayaInterview.body, daysAgo(1.5));
  addAudit(applications[0], "interview_scheduled", recruiter, daysAgo(1.5), {
    detail: interviewAuditDetail({
      scheduled_at: applications[0].interview_at as string,
      format: "video",
      interviewer_email: DEMO_MANAGER_EMAIL,
      meeting_link: null,
      notes: null,
    }),
  });

  const resumes = new Map<string, ResumeFile>();
  const maya = applications[0];
  const mayaResume = buildDemoPdf("Maya Chen", "Senior Frontend Engineer applicant (demo resume)");
  resumes.set(maya.id, { filename: "maya-chen-resume.pdf", bytes: mayaResume });
  Object.assign(maya, {
    resume_path: `demo/${maya.id}.pdf`,
    resume_filename: "maya-chen-resume.pdf",
    resume_size: mayaResume.byteLength,
  });

  // Finished scorecards so the recruiter's drawer and the comparison view have feedback to show.
  const seededCard = (
    app: Application,
    ratings: [number, number, number],
    recommendation: Scorecard["recommendation"],
    summary: string,
    daysBack: number,
  ): Scorecard => {
    const at = daysAgo(daysBack);
    const card: Scorecard = {
      id: randomUUID(),
      application_id: app.id,
      reviewer_email: DEMO_MANAGER_EMAIL,
      reviewer_name: "Marcus Hale",
      technical: ratings[0],
      communication: ratings[1],
      problem_solving: ratings[2],
      recommendation,
      summary,
      created_at: at,
      updated_at: at,
    };
    app.scorecard_count = 1;
    app.scorecard_average = averageRating([card]);
    app.scorecard_recommendation = recommendation;
    addAudit(
      app,
      "scorecard_submitted",
      { actor_name: "Marcus Hale", actor_role: "hiring_manager" },
      at,
      { detail: scorecardAuditDetail(card) },
    );
    return card;
  };
  const byEmail = (email: string) => applications.find((a) => a.email === email) as Application;
  const seededScorecards = [
    seededCard(
      byEmail("elena.petrova@example.com"),
      [5, 4, 5],
      "strong_hire",
      "Clear leader of the group. Broke down the micro-frontend migration question into sensible stages and was candid about what went wrong last time. Would raise the bar on the team.",
      5,
    ),
    seededCard(
      byEmail("tomas.rivera@example.com"),
      [4, 3, 4],
      "hire",
      "Solid on testing strategy and Storybook workflows. Needs a nudge to explain trade-offs out loud, but the fundamentals are strong.",
      3,
    ),
    seededCard(
      byEmail("maya.chen@example.com"),
      [4, 5, 4],
      "hire",
      "Excellent communicator with deep design-system experience. Portfolio review showed careful accessibility work.",
      3,
    ),
  ];

  const jobManagers = new Map<string, string>([
    [jobs[0].id, DEMO_MANAGER_EMAIL],
    [jobs[1].id, DEMO_MANAGER_EMAIL],
  ]);

  return {
    jobs,
    jobManagers,
    applications,
    events,
    scorecards: seededScorecards,
    audit,
    profiles: new Map(),
    resumes,
    otps: new Map(),
    sessionSecret: sessionSecret(),
  };
}

function demoState(): DemoState {
  // A state object from before roles or sign-in codes existed (e.g. kept alive by dev hot reload) is rebuilt.
  if (!globalThis.__talentdeskDemo?.audit || !globalThis.__talentdeskDemo.otps) {
    globalThis.__talentdeskDemo = seedDemoState();
  }
  return globalThis.__talentdeskDemo;
}

function signDemoToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: email, exp: Date.now() + SESSION_SECONDS * 1000 }),
  ).toString("base64url");
  const sig = createHmac("sha256", demoState().sessionSecret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function readDemoToken(token: string): StaffUser | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = createHmac("sha256", demoState().sessionSecret).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof sub !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    // Role and name always come from the account, never from the token.
    const account = DEMO_ACCOUNTS.find((a) => a.email === sub);
    return account ? { email: account.email, name: account.name, role: account.role } : null;
  } catch {
    return null;
  }
}

// Demo timestamps never repeat or go backwards, so audit logs and scorecards sort deterministically
// even when several writes land in the same millisecond.
let lastDemoTick = 0;
function demoNow(): string {
  lastDemoTick = Math.max(Date.now(), lastDemoTick + 1);
  return new Date(lastDemoTick).toISOString();
}

function matches(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function createDemoStore(): Store {
  const withJob = (app: Application): ApplicationWithJob => {
    const { id, slug, title, department, requirements } = demoState().jobs.find((j) => j.id === app.job_id) as Job;
    return { ...app, job: { id, slug, title, department, requirements: [...requirements] } };
  };

  const withManager = (job: Job): StaffJob => ({
    ...structuredClone(job),
    hiring_manager_email: demoState().jobManagers.get(job.id) ?? null,
  });

  const setManager = (jobId: string, email: string | null | undefined) => {
    if (email === undefined) return;
    const { jobManagers } = demoState();
    if (email === null) jobManagers.delete(jobId);
    else jobManagers.set(jobId, email);
  };

  const logAudit = (
    applicationId: string,
    action: AuditAction,
    actor: Pick<AuditEntry, "actor_name" | "actor_role">,
    extra: Partial<Pick<AuditEntry, "from_status" | "to_status" | "detail">> = {},
  ) => {
    demoState().audit.push({
      id: randomUUID(),
      application_id: applicationId,
      action,
      ...actor,
      from_status: null,
      to_status: null,
      detail: null,
      ...extra,
      created_at: demoNow(),
    });
  };

  const uniqueSlug = (base: string): string => {
    const taken = new Set(demoState().jobs.map((j) => j.slug));
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
    }
  };

  const filterJobs = (query: AdminJobListQuery) => {
    const status = query.status ?? "open";
    return demoState()
      .jobs.filter((j) => status === "all" || j.status === status)
      .filter((j) => !query.department || j.department.toLowerCase() === query.department.toLowerCase())
      .filter((j) => !query.location || matches(j.location, query.location))
      .filter((j) => !query.work_mode || j.work_mode === query.work_mode)
      .filter((j) => !query.employment_type || j.employment_type === query.employment_type)
      .filter(
        (j) =>
          !query.q ||
          matches(j.title, query.q) ||
          matches(j.summary, query.q) ||
          matches(j.department, query.q),
      )
      .sort((a, b) => jobSortKey(b).localeCompare(jobSortKey(a)) || b.created_at.localeCompare(a.created_at));
  };

  const managerCanSee = (app: Application, managerEmail: string): boolean => {
    const state = demoState();
    const job = state.jobs.find((j) => j.id === app.job_id);
    return (
      job?.status === "open" &&
      state.jobManagers.get(job.id) === managerEmail &&
      MANAGER_VISIBLE_STATUSES.includes(app.status)
    );
  };

  return {
    mode: "demo",

    async signIn(email, password) {
      // Check every account without bailing early so timing doesn't reveal which emails exist.
      let found: DemoAccount | null = null;
      for (const account of DEMO_ACCOUNTS) {
        const emailOk = safeEqual(email.toLowerCase(), account.email);
        const passwordOk = safeEqual(password, account.password);
        if (emailOk && passwordOk) found = account;
      }
      if (!found) return null;
      return {
        token: signDemoToken(found.email),
        expiresIn: SESSION_SECONDS,
        user: { email: found.email, name: found.name, role: found.role },
      };
    },

    async verifySession(token) {
      return readDemoToken(token);
    },

    async listJobs(query = {}) {
      return filterJobs(query).map((j) => structuredClone(j));
    },

    async listStaffJobs(query = {}) {
      return filterJobs(query).map(withManager);
    },

    async getJob(idOrSlug, { includeUnpublished = false } = {}) {
      const found = demoState().jobs.find((j) => j.id === idOrSlug || j.slug === idOrSlug);
      if (!found || (!includeUnpublished && found.status !== "open")) return null;
      return structuredClone(found);
    },

    async createJob(payload) {
      const state = demoState();
      const { hiring_manager_email: managerEmail, ...fields } = payload;
      if (fields.slug && state.jobs.some((j) => j.slug === fields.slug)) {
        throw new StoreError("conflict", "A job with this slug already exists");
      }
      const now = new Date().toISOString();
      const status = fields.status ?? "draft";
      const created: Job = {
        id: randomUUID(),
        slug: fields.slug ?? uniqueSlug(slugify(fields.title) || "job"),
        title: fields.title,
        department: fields.department,
        location: fields.location,
        employment_type: fields.employment_type,
        work_mode: fields.work_mode,
        summary: fields.summary ?? "",
        description: fields.description ?? "",
        requirements: fields.requirements ?? [],
        salary_min: fields.salary_min ?? null,
        salary_max: fields.salary_max ?? null,
        salary_currency: fields.salary_currency ?? "USD",
        status,
        published_at: status === "open" ? now : null,
        created_at: now,
        updated_at: now,
      };
      state.jobs.push(created);
      setManager(created.id, managerEmail);
      return withManager(created);
    },

    async updateJob(id, payload) {
      const state = demoState();
      const job = state.jobs.find((j) => j.id === id);
      if (!job) return null;
      const { hiring_manager_email: managerEmail, ...fields } = payload;
      if (fields.slug && state.jobs.some((j) => j.slug === fields.slug && j.id !== id)) {
        throw new StoreError("conflict", "A job with this slug already exists");
      }
      const now = new Date().toISOString();
      Object.assign(job, fields, { updated_at: now });
      if (job.status === "open" && !job.published_at) job.published_at = now;
      setManager(id, managerEmail);
      return withManager(job);
    },


    async closeJob(id) {
      return this.updateJob(id, { status: "closed" });
    },

    async createApplication(payload, resume) {
      const state = demoState();
      const job = state.jobs.find((j) => j.id === payload.job_id);
      if (!job || job.status !== "open") {
        throw new StoreError("job_unavailable", "This job is not accepting applications");
      }
      const email = payload.email.toLowerCase();
      if (state.applications.some((a) => a.job_id === job.id && a.email.toLowerCase() === email)) {
        throw new StoreError("conflict", "Already applied");
      }
      const now = new Date().toISOString();
      const id = randomUUID();
      const created: Application = {
        id,
        job_id: job.id,
        full_name: payload.full_name,
        email,
        phone: payload.phone ?? null,
        location: payload.location ?? null,
        skills_summary: payload.skills_summary ?? null,
        availability: payload.availability ?? null,
        work_authorization: payload.work_authorization ?? null,
        work_setup_answer: payload.work_setup_answer ?? null,
        resume_url: payload.resume_url ?? null,
        resume_path: resume ? `demo/${id}.${resumeExtension(resume.filename)}` : null,
        resume_filename: resume?.filename ?? null,
        resume_size: resume?.bytes.byteLength ?? null,
        linkedin_url: payload.linkedin_url ?? null,
        github_url: payload.github_url ?? null,
        cover_letter: payload.cover_letter ?? null,
        status: "new",
        admin_notes: null,
        scorecard_count: 0,
        scorecard_average: null,
        scorecard_recommendation: null,
        ...interviewColumns(null),
        created_at: now,
        updated_at: now,
      };
      state.applications.push(created);
      state.events.push({
        id: randomUUID(),
        application_id: id,
        kind: "submitted",
        title: "Application submitted",
        body: `We've received your application for ${job.title}.`,
        created_at: now,
      });
      logAudit(id, "application_submitted", { actor_name: created.full_name, actor_role: "candidate" });
      if (resume) state.resumes.set(id, resume);
      return { id };
    },

    async listApplications({ job_id, status, queue, recommendation, q, sort, dir, page, page_size }) {
      const filtered = demoState()
        .applications.filter((a) => !job_id || a.job_id === job_id)
        .filter((a) => !status || a.status === status)
        .filter((a) => !queue || inQueue(a, queue))
        .filter((a) => !recommendation || a.scorecard_recommendation === recommendation)
        .filter((a) => !q || matchesSearch(a, q));
      const sorted = sortApplications(filtered, sort, dir);
      const start = (page - 1) * page_size;
      return {
        total: sorted.length,
        data: sorted.slice(start, start + page_size).map((a) => structuredClone(withJob(a))),
      };
    },

    async getApplicationDetail(id) {
      const state = demoState();
      const app = state.applications.find((a) => a.id === id);
      if (!app) return null;
      return structuredClone({
        application: withJob(app),
        scorecards: state.scorecards
          .filter((s) => s.application_id === id)
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
        audit: state.audit
          .filter((e) => e.application_id === id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      });
    },

    async updateApplication(id, payload, actor) {
      const state = demoState();
      const app = state.applications.find((a) => a.id === id);
      if (!app) return null;
      const previous = app.status;
      assertInterviewStage(payload, previous);
      const previousNotes = app.admin_notes;
      const now = demoNow();
      const { interview, ...fields } = payload;
      Object.assign(app, fields, interviewChange(payload, previous), { updated_at: now });
      const staff = { actor_name: actor.name, actor_role: actor.role };
      if (payload.status && payload.status !== previous) {
        logAudit(id, "stage_changed", staff, { from_status: previous, to_status: payload.status });
        if (isCandidateVisibleChange(previous, payload.status)) {
          const { title, body } = statusEventText(payload.status);
          state.events.push({ id: randomUUID(), application_id: id, kind: "status", title, body, created_at: now });
        }
      }
      if (interview) {
        logAudit(id, "interview_scheduled", staff, { detail: interviewAuditDetail(interview) });
        const { title, body } = interviewEventText(interview.format);
        state.events.push({ id: randomUUID(), application_id: id, kind: "message", title, body, created_at: now });
      }
      if (payload.admin_notes !== undefined && payload.admin_notes !== previousNotes) {
        logAudit(id, "notes_updated", staff, { detail: "Internal notes updated" });
      }
      return { application: structuredClone(withJob(app)), previous_status: previous };
    },

    async getAnalyticsInput() {
      const state = demoState();
      return {
        jobs: state.jobs.map(({ id, title, department, status, published_at }) => ({
          id,
          title,
          department,
          status,
          published_at,
        })),
        applications: state.applications.map(({ id, job_id, status, created_at, updated_at }) => ({
          id,
          job_id,
          status,
          created_at,
          updated_at,
        })),
        transitions: state.audit.flatMap((entry) =>
          entry.action === "stage_changed" && entry.to_status
            ? [{ application_id: entry.application_id, to_status: entry.to_status, created_at: entry.created_at }]
            : [],
        ),
      };
    },

    async countActionQueues() {
      const { applications } = demoState();
      return Object.fromEntries(
        ACTION_QUEUES.map((queue) => [queue, applications.filter((a) => inQueue(a, queue)).length]),
      ) as ActionCounts;
    },

    async getResume(applicationId) {
      const resume = demoState().resumes.get(applicationId);
      return resume ? { filename: resume.filename, bytes: resume.bytes } : null;
    },

    async lookupStatus(email) {
      return demoState()
        .applications.filter((a) => a.email.toLowerCase() === email)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((a) => ({
          job_title: withJob(a).job.title,
          status: toCandidateStatus(a.status),
          applied_at: a.created_at,
          updated_at: a.updated_at,
        }));
    },

    async getManagerWorkspace(manager) {
      const state = demoState();
      const jobs = state.jobs.filter((j) => j.status === "open" && state.jobManagers.get(j.id) === manager.email);
      const jobIds = new Set(jobs.map((j) => j.id));
      const mine = new Map(
        state.scorecards.filter((s) => s.reviewer_email === manager.email).map((s) => [s.application_id, s]),
      );
      const candidates = state.applications
        .filter((a) => jobIds.has(a.job_id) && MANAGER_VISIBLE_STATUSES.includes(a.status))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map((a) =>
          toManagerCandidate(a, jobs.find((j) => j.id === a.job_id)?.title ?? "", structuredClone(mine.get(a.id) ?? null)),
        );
      return {
        manager: { email: manager.email, name: manager.name },
        roles: jobs.map(({ id, title, department, location, work_mode, summary, requirements }) => ({
          job: { id, title, department, location, work_mode, summary, requirements: [...requirements] },
          candidate_count: candidates.filter((c) => c.job_id === id).length,
        })),
        candidates,
      };
    },

    async canManagerAccess(applicationId, managerEmail) {
      const app = demoState().applications.find((a) => a.id === applicationId);
      return app ? managerCanSee(app, managerEmail) : false;
    },

    async saveScorecard(applicationId, reviewer, payload) {
      const state = demoState();
      const app = state.applications.find((a) => a.id === applicationId);
      if (!app || !managerCanSee(app, reviewer.email)) return null;

      const now = demoNow();
      const existing = state.scorecards.find(
        (s) => s.application_id === applicationId && s.reviewer_email === reviewer.email,
      );
      let card: Scorecard;
      if (existing) {
        card = Object.assign(existing, toScorecardRow(applicationId, reviewer, payload), { updated_at: now });
      } else {
        card = { id: randomUUID(), ...toScorecardRow(applicationId, reviewer, payload), created_at: now, updated_at: now };
        state.scorecards.push(card);
      }
      app.scorecard_count = state.scorecards.filter((s) => s.application_id === applicationId).length;
      app.scorecard_average = averageRating(state.scorecards.filter((s) => s.application_id === applicationId));
      app.scorecard_recommendation = payload.recommendation;
      logAudit(
        applicationId,
        "scorecard_submitted",
        { actor_name: reviewer.name, actor_role: reviewer.role },
        { detail: `${existing ? "Updated: " : ""}${scorecardAuditDetail(payload)}` },
      );
      return structuredClone(card);
    },

    async listCandidateApplications(email) {
      const state = demoState();
      return state.applications
        .filter((a) => a.email.toLowerCase() === email)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((a) =>
          toCandidateApplication(
            a,
            withJob(a).job,
            state.events.filter((e) => e.application_id === a.id),
          ),
        );
    },

    async withdrawApplication(id, email) {
      const state = demoState();
      const app = state.applications.find((a) => a.id === id && a.email.toLowerCase() === email);
      if (!app) return null;
      if (!canWithdraw(app.status)) throw new StoreError("conflict", WITHDRAW_CONFLICT);
      const previous = app.status;
      const now = new Date().toISOString();
      app.status = "withdrawn";
      app.updated_at = now;
      logAudit(
        id,
        "candidate_withdrew",
        { actor_name: app.full_name, actor_role: "candidate" },
        { from_status: previous, to_status: "withdrawn" },
      );
      state.events.push({
        id: randomUUID(),
        application_id: id,
        kind: "withdrawn",
        title: "Application withdrawn",
        body: "You withdrew this application.",
        created_at: now,
      });
      return toCandidateApplication(
        app,
        withJob(app).job,
        state.events.filter((e) => e.application_id === id),
      );
    },

    async getCandidateProfile(email) {
      const state = demoState();
      const saved = state.profiles.get(email);
      if (saved) return { ...saved };
      const latest = state.applications
        .filter((a) => a.email.toLowerCase() === email)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return defaultProfile(email, latest ?? null);
    },

    async saveCandidateProfile(email, patch) {
      const merged = mergeProfile(await this.getCandidateProfile(email), patch);
      demoState().profiles.set(email, merged);
      return { ...merged };
    },

    async issueCandidateOtp(email, codeHash, expiresAt) {
      demoState().otps.set(email, { codeHash, expiresAt: expiresAt.getTime(), attempts: 0, consumed: false });
    },

    async verifyCandidateOtp(email, codeHash) {
      const { otps } = demoState();
      const otp = otps.get(email);
      if (!otp || otp.consumed || otp.expiresAt <= Date.now()) return "invalid";
      if (otp.attempts >= OTP_MAX_ATTEMPTS) return "locked";
      otp.attempts += 1;
      if (!safeEqual(otp.codeHash, codeHash)) return otp.attempts >= OTP_MAX_ATTEMPTS ? "locked" : "invalid";
      otp.consumed = true;
      return "ok";
    },
  };
}

// Supabase store

const APPLICATION_SELECT = "*, job:jobs!inner(id, slug, title, department, requirements)";
const RESUME_BUCKET = "resumes";

interface PgError {
  code?: string;
  message: string;
}

function throwDbError(error: PgError): never {
  if (error.code === "23505") throw new StoreError("conflict", "Duplicate value");
  if (error.code === "23503") throw new StoreError("job_unavailable", "Referenced job does not exist");
  throw new Error(`Supabase error${error.code ? ` ${error.code}` : ""}: ${error.message}`);
}

const READ_PAGE_SIZE = 1000;
const READ_MAX_PAGES = 100;

// PostgREST caps every response, so larger tables are read one page at a time.
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: PgError | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let index = 0; index < READ_MAX_PAGES; index++) {
    const { data, error } = await page(index * READ_PAGE_SIZE, (index + 1) * READ_PAGE_SIZE - 1);
    if (error) throwDbError(error);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < READ_PAGE_SIZE) break;
  }
  return rows;
}

function createSupabaseStore(): Store {
  const db = getServiceClient();

  // The timeline is a nice-to-have: a failed log write must not undo the change that triggered it.
  async function addEvent(applicationId: string, kind: CandidateEventKind, title: string, body: string | null) {
    const { error } = await db.from("application_events").insert({ application_id: applicationId, kind, title, body });
    if (error) console.error("[talentdesk] could not record application event:", error.message);
  }

  // Same rule for the audit log.
  async function addAudit(
    applicationId: string,
    action: AuditAction,
    actor: Pick<AuditEntry, "actor_name" | "actor_role">,
    extra: Partial<Pick<AuditEntry, "from_status" | "to_status" | "detail">> = {},
  ) {
    const { error } = await db.from("application_audit").insert({
      application_id: applicationId,
      action,
      ...actor,
      from_status: extra.from_status ?? null,
      to_status: extra.to_status ?? null,
      detail: extra.detail ?? null,
    });
    if (error) console.error("[talentdesk] could not record audit entry:", error.message);
  }

  function filteredJobs(query: AdminJobListQuery) {
    const status = query.status ?? "open";
    let req = db
      .from("jobs")
      .select("*")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (status !== "all") req = req.eq("status", status);
    if (query.department) req = req.ilike("department", query.department);
    if (query.location) req = req.ilike("location", `%${query.location}%`);
    if (query.work_mode) req = req.eq("work_mode", query.work_mode);
    if (query.employment_type) req = req.eq("employment_type", query.employment_type);
    if (query.q) {
      req = req.or(`title.ilike.%${query.q}%,summary.ilike.%${query.q}%,department.ilike.%${query.q}%`);
    }
    return req;
  }

  async function withManagers(jobs: Job[]): Promise<StaffJob[]> {
    if (jobs.length === 0) return [];
    const { data, error } = await db
      .from("job_managers")
      .select("job_id, manager_email")
      .in(
        "job_id",
        jobs.map((j) => j.id),
      );
    if (error) throwDbError(error);
    const byJob = new Map((data as { job_id: string; manager_email: string }[]).map((m) => [m.job_id, m.manager_email]));
    return jobs.map((job) => ({ ...job, hiring_manager_email: byJob.get(job.id) ?? null }));
  }

  // undefined = leave as is, null = unassign.
  async function setManager(jobId: string, email: string | null | undefined) {
    if (email === undefined) return;
    const { error } =
      email === null
        ? await db.from("job_managers").delete().eq("job_id", jobId)
        : await db.from("job_managers").upsert({ job_id: jobId, manager_email: email }, { onConflict: "job_id" });
    if (error) throwDbError(error);
  }

  async function managerJobIds(managerEmail: string): Promise<string[]> {
    const { data, error } = await db.from("job_managers").select("job_id").eq("manager_email", managerEmail);
    if (error) throwDbError(error);
    return (data as { job_id: string }[]).map((row) => row.job_id);
  }

  // Loads an application the manager may see, or null.
  async function managerApplication(applicationId: string, managerEmail: string): Promise<Application | null> {
    const { data, error } = await db
      .from("applications")
      .select("*, job:jobs!inner(status)")
      .eq("id", applicationId)
      .maybeSingle();
    if (error) throwDbError(error);
    if (!data) return null;
    const { job, ...app } = data as unknown as Application & { job: { status: JobStatus } };
    if (job.status !== "open" || !MANAGER_VISIBLE_STATUSES.includes(app.status)) return null;
    if (!(await managerJobIds(managerEmail)).includes(app.job_id)) return null;
    return app;
  }

  async function candidateApplications(email: string, onlyId?: string): Promise<CandidateApplication[]> {
    let req = db
      .from("applications")
      .select(
        "id, status, created_at, updated_at, interview_at, interview_format, interview_link, interview_notes, job:jobs!inner(title, department)",
      )
      .eq("email", email)
      .order("created_at", { ascending: false })
      .limit(50);
    if (onlyId) req = req.eq("id", onlyId);
    const { data, error } = await req;
    if (error) throwDbError(error);
    const rows = data as unknown as {
      id: string;
      status: ApplicationStatus;
      created_at: string;
      updated_at: string;
      interview_at: string | null;
      interview_format: Application["interview_format"];
      interview_link: string | null;
      interview_notes: string | null;
      job: { title: string; department: string };
    }[];
    if (rows.length === 0) return [];

    const { data: events, error: eventsError } = await db
      .from("application_events")
      .select("id, application_id, kind, title, body, created_at")
      .in(
        "application_id",
        rows.map((r) => r.id),
      );
    if (eventsError) throwDbError(eventsError);
    const byApplication = Map.groupBy(
      (events ?? []) as (CandidateTimelineEvent & { application_id: string })[],
      (e) => e.application_id,
    );
    return rows.map((row) => toCandidateApplication(row, row.job, byApplication.get(row.id) ?? []));
  }

  return {
    mode: "supabase",

    async signIn(email, password) {
      const { data, error } = await getAnonClient().auth.signInWithPassword({ email, password });
      if (error || !data.session || !data.user) return null;
      const user = staffFromAuthUser(data.user, email);
      if (!user) return null;
      return { token: data.session.access_token, expiresIn: data.session.expires_in, user };
    },

    async verifySession(token) {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user) return null;
      return staffFromAuthUser(data.user, "");
    },

    async listJobs(query = {}) {
      const { data, error } = await filteredJobs(query);
      if (error) throwDbError(error);
      return data as Job[];
    },

    async listStaffJobs(query = {}) {
      const { data, error } = await filteredJobs(query);
      if (error) throwDbError(error);
      return withManagers(data as Job[]);
    },

    async getJob(idOrSlug, { includeUnpublished = false } = {}) {
      const isId = /^[0-9a-f-]{36}$/i.test(idOrSlug);
      let req = db.from("jobs").select("*").eq(isId ? "id" : "slug", idOrSlug);
      if (!includeUnpublished) req = req.eq("status", "open");
      const { data, error } = await req.maybeSingle();
      if (error) throwDbError(error);
      return (data as Job | null) ?? null;
    },

    async createJob(payload) {
      const { hiring_manager_email: managerEmail, ...fields } = payload;
      const status = fields.status ?? "draft";
      const row = {
        ...fields,
        status,
        published_at: status === "open" ? new Date().toISOString() : null,
      };
      const base = fields.slug ?? (slugify(fields.title) || "job");

      // A caller-supplied slug must be exact; a generated one gets a suffix on collision.
      for (let attempt = 0; attempt < 5; attempt++) {
        const slug =
          attempt === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
        const { data, error } = await db.from("jobs").insert({ ...row, slug }).select("*").single();
        if (!error) {
          const job = data as Job;
          await setManager(job.id, managerEmail);
          return { ...job, hiring_manager_email: managerEmail ?? null };
        }
        if (error.code !== "23505" || fields.slug) throwDbError(error);
      }
      throw new StoreError("conflict", "Could not generate a unique slug");
    },

    async updateJob(id, payload) {
      const { data: current, error: readError } = await db
        .from("jobs")
        .select("published_at")
        .eq("id", id)
        .maybeSingle();
      if (readError) throwDbError(readError);
      if (!current) return null;

      const { hiring_manager_email: managerEmail, ...fields } = payload;
      const patch: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() };
      if (fields.status === "open" && !current.published_at) patch.published_at = new Date().toISOString();

      const { data, error } = await db.from("jobs").update(patch).eq("id", id).select("*").maybeSingle();
      if (error) throwDbError(error);
      if (!data) return null;
      await setManager(id, managerEmail);
      return (await withManagers([data as Job]))[0];
    },


    async closeJob(id) {
      return this.updateJob(id, { status: "closed" });
    },

    async createApplication(payload, resume) {
      const { data: job, error: jobError } = await db
        .from("jobs")
        .select("id")
        .eq("id", payload.job_id)
        .eq("status", "open")
        .maybeSingle();
      if (jobError) throwDbError(jobError);
      if (!job) throw new StoreError("job_unavailable", "This job is not accepting applications");

      const id = randomUUID();
      const resumeType = resume ? resumeExtension(resume.filename) : null;
      const resumePath = resume ? `${id}/resume.${resumeType}` : null;

      // Upload first so a storage failure cannot leave a broken application.
      if (resume && resumePath && resumeType) {
        const { error } = await db.storage.from(RESUME_BUCKET)
          .upload(resumePath, resume.bytes, { contentType: RESUME_MIME_TYPES[resumeType], upsert: false });
        if (error) throw new Error("Résumé upload failed");
      }

      const { error } = await db.from("applications").insert({
        id,
        job_id: payload.job_id,
        full_name: payload.full_name,
        email: payload.email,
        phone: payload.phone ?? null,
        location: payload.location ?? null,
        skills_summary: payload.skills_summary ?? null,
        availability: payload.availability ?? null,
        work_authorization: payload.work_authorization ?? null,
        work_setup_answer: payload.work_setup_answer ?? null,
        resume_url: payload.resume_url ?? null,
        resume_path: resumePath,
        resume_filename: resume?.filename ?? null,
        resume_size: resume?.bytes.byteLength ?? null,
        linkedin_url: payload.linkedin_url ?? null,
        github_url: payload.github_url ?? null,
        cover_letter: payload.cover_letter ?? null,
      });
      if (error) {
        // Only compensate definite database rejections. A transport failure may have committed.
        if (resumePath && /^[0-9A-Z]{5}$/.test(error.code ?? "")) {
          try {
            const cleanup = await db.storage.from(RESUME_BUCKET).remove([resumePath]);
            if (cleanup.error) console.error("Résumé cleanup required", id);
          } catch {
            console.error("Résumé cleanup required", id);
          }
        } else if (resumePath) {
          console.error("Verify résumé ownership before cleanup", id);
        }
        throwDbError(error);
      }
      await addEvent(id, "submitted", "Application submitted", "We've received your application.");
      await addAudit(id, "application_submitted", { actor_name: payload.full_name, actor_role: "candidate" });
      return { id };
    },

    async listApplications({ job_id, status, queue, recommendation, q, sort = "created_at", dir, page, page_size }) {
      const ascending = (dir ?? defaultDirection(sort)) === "asc";
      let req = db.from("applications").select(APPLICATION_SELECT, { count: "exact" });
      if (job_id) req = req.eq("job_id", job_id);
      if (status) req = req.eq("status", status);
      if (queue) {
        req = req.in("status", [...ACTION_QUEUE_STATUSES[queue]]);
        if (queue === "feedback") req = req.eq("scorecard_count", 0);
      }
      if (recommendation) req = req.eq("scorecard_recommendation", recommendation);
      if (q) {
        req = req.or(
          `full_name.ilike.%${q}%,email.ilike.%${q}%,skills_summary.ilike.%${q}%,admin_notes.ilike.%${q}%`,
        );
      }
      if (sort === "status") req = req.order("status_rank", { ascending });
      else if (sort === "rating") req = req.order("scorecard_average", { ascending, nullsFirst: false });
      else req = req.order("created_at", { ascending });
      // Newest first within equal values, then id so paging never repeats or skips a row.
      if (sort !== "created_at") req = req.order("created_at", { ascending: false });
      req = req.order("id").range((page - 1) * page_size, page * page_size - 1);
      const { data, error, count } = await req;
      if (error) throwDbError(error);
      return { data: data as unknown as ApplicationWithJob[], total: count ?? 0 };
    },

    async getApplicationDetail(id) {
      const { data, error } = await db.from("applications").select(APPLICATION_SELECT).eq("id", id).maybeSingle();
      if (error) throwDbError(error);
      if (!data) return null;
      const [scorecards, audit] = await Promise.all([
        db.from("scorecards").select("*").eq("application_id", id).order("updated_at", { ascending: false }),
        db.from("application_audit").select("*").eq("application_id", id).order("created_at", { ascending: false }),
      ]);
      if (scorecards.error) throwDbError(scorecards.error);
      if (audit.error) throwDbError(audit.error);
      return {
        application: data as unknown as ApplicationWithJob,
        scorecards: scorecards.data as Scorecard[],
        audit: audit.data as AuditEntry[],
      };
    },

    async updateApplication(id, payload, actor) {
      const { data: current, error: readError } = await db
        .from("applications")
        .select("status, admin_notes, updated_at")
        .eq("id", id)
        .maybeSingle();
      if (readError) throwDbError(readError);
      const previous = current as { updated_at: string; status: ApplicationStatus; admin_notes: string | null } | null;
      if (!previous) return null;
      assertInterviewStage(payload, previous.status);

      const { interview, ...fields } = payload;
      const audit: { action: AuditAction; detail?: string }[] = [];
      const events: { kind: CandidateEventKind; title: string; body: string | null }[] = [];
      if (payload.status && payload.status !== previous.status) {
        audit.push({ action: "stage_changed" });
        if (isCandidateVisibleChange(previous.status, payload.status)) {
          events.push({ kind: "status", ...statusEventText(payload.status) });
        }
      }
      if (interview) {
        audit.push({ action: "interview_scheduled", detail: interviewAuditDetail(interview) });
        events.push({ kind: "message", ...interviewEventText(interview.format) });
      }
      if (payload.admin_notes !== undefined && payload.admin_notes !== previous.admin_notes) {
        audit.push({ action: "notes_updated", detail: "Internal notes updated" });
      }
      if (!audit.length) {
        const { data, error } = await db.from("applications").select(APPLICATION_SELECT)
          .eq("id", id).eq("updated_at", previous.updated_at).maybeSingle();
        if (error) throwDbError(error);
        if (!data) throw new StoreError("conflict", "Application changed. Refresh and retry.");
        return { application: data as unknown as ApplicationWithJob, previous_status: previous.status };
      }
      const { data, error } = await db.rpc("apply_hiring_change", {
        p_id: id, p_version: previous.updated_at, p_actor: actor.name, p_email: null,
        p_patch: { ...fields, ...interviewChange(payload, previous.status) },
        p_audit: audit, p_events: events,
      });
      if (error) throwDbError(error);
      if (!data) throw new StoreError("conflict", "Application changed. Refresh and retry.");
      return { application: data as ApplicationWithJob, previous_status: previous.status };
    },

    async getAnalyticsInput() {
      const [jobs, applications, transitions] = await Promise.all([
        readAll<AnalyticsInput["jobs"][number]>((from, to) =>
          db.from("jobs").select("id, title, department, status, published_at").order("id").range(from, to),
        ),
        readAll<AnalyticsInput["applications"][number]>((from, to) =>
          db.from("applications").select("id, job_id, status, created_at, updated_at").order("id").range(from, to),
        ),
        readAll<AnalyticsInput["transitions"][number]>((from, to) =>
          db
            .from("application_audit")
            .select("application_id, to_status, created_at")
            .eq("action", "stage_changed")
            .not("to_status", "is", null)
            .order("id")
            .range(from, to),
        ),
      ]);
      return { jobs, applications, transitions };
    },

    async countActionQueues() {
      const counts = await Promise.all(
        ACTION_QUEUES.map(async (queue) => {
          let req = db
            .from("applications")
            .select("id", { count: "exact", head: true })
            .in("status", [...ACTION_QUEUE_STATUSES[queue]]);
          if (queue === "feedback") req = req.eq("scorecard_count", 0);
          const { count, error } = await req;
          if (error) throwDbError(error);
          return [queue, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(counts) as ActionCounts;
    },

    async getResume(applicationId) {
      const { data: row, error } = await db
        .from("applications")
        .select("resume_path, resume_filename")
        .eq("id", applicationId)
        .maybeSingle();
      if (error) throwDbError(error);
      const { resume_path: path, resume_filename: filename } = (row ?? {}) as {
        resume_path?: string | null;
        resume_filename?: string | null;
      };
      if (!path) return null;

      const { data: blob, error: downloadError } = await db.storage.from(RESUME_BUCKET).download(path);
      if (downloadError || !blob) return null;
      return { filename: filename ?? "resume.pdf", bytes: new Uint8Array(await blob.arrayBuffer()) };
    },

    async lookupStatus(email) {
      const { data, error } = await db
        .from("applications")
        .select("status, created_at, updated_at, job:jobs!inner(title)")
        .eq("email", email)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throwDbError(error);
      return (data as unknown as { status: PublicApplicationStatus["status"] | ApplicationStatus; created_at: string; updated_at: string; job: { title: string } }[]).map(
        (row) => ({
          job_title: row.job.title,
          status: toCandidateStatus(row.status as ApplicationStatus),
          applied_at: row.created_at,
          updated_at: row.updated_at,
        }),
      );
    },

    async getManagerWorkspace(manager) {
      const jobIds = await managerJobIds(manager.email);
      const empty = { manager: { email: manager.email, name: manager.name }, roles: [], candidates: [] };
      if (jobIds.length === 0) return empty;

      const { data: jobRows, error: jobError } = await db
        .from("jobs")
        .select("id, title, department, location, work_mode, summary, requirements")
        .in("id", jobIds)
        .eq("status", "open")
        .order("title");
      if (jobError) throwDbError(jobError);
      const jobs = jobRows as ManagerWorkspaceData["roles"][number]["job"][];
      if (jobs.length === 0) return empty;

      const { data: appRows, error: appError } = await db
        .from("applications")
        .select("*")
        .in(
          "job_id",
          jobs.map((j) => j.id),
        )
        .in("status", [...MANAGER_VISIBLE_STATUSES])
        .order("updated_at", { ascending: false });
      if (appError) throwDbError(appError);
      const apps = appRows as Application[];

      const { data: cardRows, error: cardError } = await db
        .from("scorecards")
        .select("*")
        .eq("reviewer_email", manager.email)
        .in(
          "application_id",
          apps.map((a) => a.id),
        );
      if (cardError) throwDbError(cardError);
      const mine = new Map((cardRows as Scorecard[]).map((s) => [s.application_id, s]));

      const titles = new Map(jobs.map((j) => [j.id, j.title]));
      const candidates = apps.map((a) => toManagerCandidate(a, titles.get(a.job_id) ?? "", mine.get(a.id) ?? null));
      return {
        manager: empty.manager,
        roles: jobs.map((job) => ({ job, candidate_count: candidates.filter((c) => c.job_id === job.id).length })),
        candidates,
      };
    },

    async canManagerAccess(applicationId, managerEmail) {
      return (await managerApplication(applicationId, managerEmail)) !== null;
    },

    async saveScorecard(applicationId, reviewer, payload) {
      if (!(await managerApplication(applicationId, reviewer.email))) return null;

      const { data: existing, error: readError } = await db
        .from("scorecards")
        .select("id")
        .eq("application_id", applicationId)
        .eq("reviewer_email", reviewer.email)
        .maybeSingle();
      if (readError) throwDbError(readError);

      const { data, error } = await db
        .from("scorecards")
        .upsert(
          { ...toScorecardRow(applicationId, reviewer, payload), updated_at: new Date().toISOString() },
          { onConflict: "application_id,reviewer_email" },
        )
        .select("*")
        .single();
      if (error) throwDbError(error);

      const { data: cards, error: cardsError } = await db
        .from("scorecards")
        .select("technical, communication, problem_solving")
        .eq("application_id", applicationId);
      if (cardsError) throwDbError(cardsError);
      const all = (cards ?? []) as Pick<Scorecard, "technical" | "communication" | "problem_solving">[];
      const { error: updateError } = await db
        .from("applications")
        .update({
          scorecard_count: all.length,
          scorecard_average: averageRating(all),
          scorecard_recommendation: payload.recommendation,
        })
        .eq("id", applicationId);
      if (updateError) throwDbError(updateError);

      await addAudit(
        applicationId,
        "scorecard_submitted",
        { actor_name: reviewer.name, actor_role: reviewer.role },
        { detail: `${existing ? "Updated: " : ""}${scorecardAuditDetail(payload)}` },
      );
      return data as Scorecard;
    },

    async listCandidateApplications(email) {
      return candidateApplications(email);
    },

    async withdrawApplication(id, email) {
      const { data: row, error } = await db.from("applications").select("status, updated_at")
        .eq("id", id).eq("email", email).maybeSingle();
      if (error) throwDbError(error);
      if (!row) return null;
      if (!WITHDRAWABLE_STATUSES.includes(row.status)) throw new StoreError("conflict", WITHDRAW_CONFLICT);
      const saved = await db.rpc("apply_hiring_change", {
        p_id: id, p_version: row.updated_at, p_patch: { status: "withdrawn" },
        p_actor: "Candidate", p_email: email,
        p_audit: [{ action: "candidate_withdrew" }],
        p_events: [{ kind: "withdrawn", title: "Application withdrawn", body: "You withdrew this application." }],
      });
      if (saved.error) throwDbError(saved.error);
      if (!saved.data) throw new StoreError("conflict", WITHDRAW_CONFLICT);
      const [withdrawn] = await candidateApplications(email, id);
      return withdrawn ?? null;
    },

    async getCandidateProfile(email) {
      const { data, error } = await db.from("candidate_profiles").select("*").eq("email", email).maybeSingle();
      if (error) throwDbError(error);
      if (data) return data as CandidateProfile;

      const { data: latest, error: latestError } = await db
        .from("applications")
        .select("*")
        .eq("email", email)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestError) throwDbError(latestError);
      return defaultProfile(email, (latest as Application | null) ?? null);
    },

    async saveCandidateProfile(email, patch) {
      const merged = mergeProfile(await this.getCandidateProfile(email), patch);
      const { data, error } = await db
        .from("candidate_profiles")
        .upsert(merged, { onConflict: "email" })
        .select("*")
        .single();
      if (error) throwDbError(error);
      return data as CandidateProfile;
    },

    async issueCandidateOtp(email, codeHash, expiresAt) {
      await db.from("candidate_login_codes").delete().lt("expires_at", new Date().toISOString());
      const { error: clearError } = await db.from("candidate_login_codes").delete().eq("email", email);
      if (clearError) throwDbError(clearError);
      const { error } = await db
        .from("candidate_login_codes")
        .insert({ email, code_hash: codeHash, expires_at: expiresAt.toISOString() });
      if (error) throwDbError(error);
    },

    async verifyCandidateOtp(email, codeHash) {
      const { data, error } = await db
        .from("candidate_login_codes")
        .select("id, code_hash, attempts, expires_at")
        .eq("email", email)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throwDbError(error);
      const row = data as { id: string; code_hash: string; attempts: number; expires_at: string } | null;
      if (!row || new Date(row.expires_at).getTime() <= Date.now()) return "invalid";
      if (row.attempts >= OTP_MAX_ATTEMPTS) return "locked";

      // The attempt is counted before the comparison, and only one concurrent request can win this
      // update, so parallel guesses can't get more than OTP_MAX_ATTEMPTS tries.
      const { data: counted, error: countError } = await db
        .from("candidate_login_codes")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id)
        .eq("attempts", row.attempts)
        .is("consumed_at", null)
        .select("id")
        .maybeSingle();
      if (countError) throwDbError(countError);
      if (!counted) return "invalid";

      if (!safeEqual(row.code_hash, codeHash)) return row.attempts + 1 >= OTP_MAX_ATTEMPTS ? "locked" : "invalid";

      const { data: consumed, error: consumeError } = await db
        .from("candidate_login_codes")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", row.id)
        .is("consumed_at", null)
        .select("id")
        .maybeSingle();
      if (consumeError) throwDbError(consumeError);
      return consumed ? "ok" : "invalid";
    },
  };
}

// Entry point

let cached: Store | undefined;

// Uses Supabase when all three env keys are set. The seeded in-memory demo is only for local runs,
// or for production when TALENTDESK_DEMO_MODE=true is set on purpose. Anything else throws.
export function getStore(): Store {
  if (!cached) {
    assertRuntimeConfig();
    cached = isSupabaseConfigured() ? createSupabaseStore() : createDemoStore();
    if (cached.mode === "demo") {
      console.info(
        isProduction()
          ? "[talentdesk] TALENTDESK_DEMO_MODE=true: serving the in-memory demo store with public demo logins."
          : `[talentdesk] Supabase env keys not set, using the in-memory demo store (login: ${DEMO_ADMIN_EMAIL}).`,
      );
    }
  }
  return cached;
}
