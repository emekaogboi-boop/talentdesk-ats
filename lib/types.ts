export const JOB_STATUSES = ["draft", "open", "closed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "internship"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_MODES = ["onsite", "hybrid", "remote"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const APPLICATION_STATUSES = [
  "new",
  "screening",
  "recruiter_review",
  "manager_review",
  "shortlisted",
  "interview_scheduled",
  "interview_completed",
  "offer_pending",
  "offer_sent",
  "hired",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

// Internal staff roles. "recruiter" runs the pipeline; "hiring_manager" only sees the
// roles assigned to them and the candidates shortlisted for those roles.
export const STAFF_ROLES = ["recruiter", "hiring_manager"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffUser {
  email: string;
  name: string;
  role: StaffRole;
}

// Dashboard "Action Required" queues, each backed by a set of pipeline stages.
export const ACTION_QUEUES = ["review", "feedback", "offers"] as const;
export type ActionQueue = (typeof ACTION_QUEUES)[number];

export const ACTION_QUEUE_STATUSES: Record<ActionQueue, readonly ApplicationStatus[]> = {
  review: ["new"],
  // Waiting on the hiring manager: still no scorecard on file (see scorecard_count).
  feedback: ["manager_review", "interview_completed"],
  offers: ["offer_pending", "offer_sent"],
};

export type ActionCounts = Record<ActionQueue, number>;

// Stages in which a hiring manager can see a candidate and submit a scorecard.
export const MANAGER_VISIBLE_STATUSES: readonly ApplicationStatus[] = [
  "manager_review",
  "shortlisted",
  "interview_scheduled",
  "interview_completed",
];

export const RECOMMENDATIONS = ["strong_hire", "hire", "no_hire"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const RECOMMENDATION_LABELS: Record<Recommendation, string> = {
  strong_hire: "Strong Hire",
  hire: "Hire",
  no_hire: "No Hire",
};

export const INTERVIEW_FORMATS = ["video", "phone", "onsite"] as const;
export type InterviewFormat = (typeof INTERVIEW_FORMATS)[number];

export const INTERVIEW_FORMAT_LABELS: Record<InterviewFormat, string> = {
  video: "Video call",
  phone: "Phone call",
  onsite: "On-site",
};

export const APPLICATION_SORTS = ["created_at", "status", "rating"] as const;
export type ApplicationSort = (typeof APPLICATION_SORTS)[number];

export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export const MAX_COMPARE_CANDIDATES = 3;

export const SCORECARD_CRITERIA = [
  { key: "technical", label: "Technical / Role Skill" },
  { key: "communication", label: "Communication" },
  { key: "problem_solving", label: "Problem Solving" },
] as const;
export type ScorecardCriterion = (typeof SCORECARD_CRITERIA)[number]["key"];

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export const RESUME_MIME_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export type ResumeExtension = keyof typeof RESUME_MIME_TYPES;

export function resumeExtension(filename: string): ResumeExtension {
  return /\.docx$/i.test(filename) ? "docx" : "pdf";
}

// Row shapes match the database columns. Timestamps are ISO 8601 strings.

export interface Job {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  employment_type: EmploymentType;
  work_mode: WorkMode;
  summary: string;
  description: string;
  requirements: string[];
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  status: JobStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

// A job as recruiters see it. The hiring manager assignment is internal, so it never
// appears on the public Job shape.
export type StaffJob = Job & { hiring_manager_email: string | null };

export interface Application {
  id: string;
  job_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  location: string | null;
  skills_summary: string | null;
  availability: string | null;
  work_authorization: string | null;
  work_setup_answer: string | null;
  // Legacy link to an externally hosted resume.
  resume_url: string | null;
  // Uploaded PDF or DOCX, served to admins through /api/applications/[id]/resume.
  resume_path: string | null;
  resume_filename: string | null;
  resume_size: number | null;
  linkedin_url: string | null;
  github_url: string | null;
  cover_letter: string | null;
  status: ApplicationStatus;
  // Internal recruiter notes. Never sent to hiring managers or to the candidate portal.
  admin_notes: string | null;
  // Number of hiring manager scorecards on file.
  scorecard_count: number;
  // Mean of every criterion across all scorecards (1-5), and the most recent scorecard's recommendation.
  scorecard_average: number | null;
  scorecard_recommendation: Recommendation | null;
  // Latest interview booking. All five are null until an interview is scheduled.
  // Unlike admin_notes, interview_notes are shared with the candidate.
  interview_at: string | null;
  interview_format: InterviewFormat | null;
  interviewer_email: string | null;
  interview_link: string | null;
  interview_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InterviewDetails {
  scheduled_at: string;
  format: InterviewFormat;
  interviewer_email: string;
  meeting_link: string | null;
  notes: string | null;
}

export type ApplicationWithJob = Application & {
  job: Pick<Job, "id" | "slug" | "title" | "department">;
};

export interface Scorecard {
  id: string;
  application_id: string;
  reviewer_email: string;
  reviewer_name: string;
  technical: number;
  communication: number;
  problem_solving: number;
  recommendation: Recommendation;
  summary: string;
  created_at: string;
  updated_at: string;
}

export type ScorecardPayload = Pick<
  Scorecard,
  "technical" | "communication" | "problem_solving" | "recommendation" | "summary"
>;

export type AuditAction =
  | "application_submitted"
  | "stage_changed"
  | "notes_updated"
  | "scorecard_submitted"
  | "interview_scheduled"
  | "candidate_withdrew";

export interface AuditEntry {
  id: string;
  application_id: string;
  action: AuditAction;
  actor_name: string;
  actor_role: StaffRole | "candidate" | "system";
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus | null;
  detail: string | null;
  created_at: string;
}

// Everything the recruiter's candidate drawer shows.
export interface ApplicationDetail {
  application: ApplicationWithJob;
  scorecards: Scorecard[];
  audit: AuditEntry[];
}

// What a hiring manager may see about a candidate: no recruiter notes, audit log or
// other reviewers' scorecards.
export interface ManagerCandidate {
  id: string;
  job_id: string;
  job_title: string;
  full_name: string;
  email: string;
  location: string | null;
  skills_summary: string | null;
  availability: string | null;
  cover_letter: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  has_resume: boolean;
  resume_filename: string | null;
  status: ApplicationStatus;
  applied_at: string;
  my_scorecard: Scorecard | null;
}

export interface ManagerRole {
  job: Pick<Job, "id" | "title" | "department" | "location" | "work_mode" | "summary">;
  candidate_count: number;
}

export interface ManagerWorkspaceData {
  manager: { email: string; name: string };
  roles: ManagerRole[];
  candidates: ManagerCandidate[];
}

// Recruitment analytics --------------------------------------------------------

export interface AnalyticsInput {
  jobs: Pick<Job, "id" | "title" | "department" | "status" | "published_at">[];
  applications: Pick<Application, "id" | "job_id" | "status" | "created_at" | "updated_at">[];
  // Every stage change on record, in any order.
  transitions: { application_id: string; to_status: ApplicationStatus; created_at: string }[];
}

export interface StageAnalytics {
  stage: ApplicationStatus;
  // Applications that were in this stage or got past it.
  reached: number;
  // Applications sitting in this stage right now.
  current: number;
  // Share (0-1) of those that reached this stage and also reached the next one.
  conversion_to_next: number | null;
  avg_days_in_stage: number | null;
}

export interface RoleProgress {
  job_id: string;
  title: string;
  department: string;
  days_open: number | null;
  total: number;
  active: number;
  interviewing: number;
  offers: number;
  hired: number;
  furthest_stage: ApplicationStatus | null;
  // Furthest pipeline stage reached by a live candidate, as a percentage of the whole pipeline.
  progress_percent: number;
}

export interface RecruitmentAnalytics {
  as_of: string;
  total_applications: number;
  hired: number;
  rejected: number;
  withdrawn: number;
  // Hired divided by all applications (0-1).
  overall_conversion: number | null;
  stages: StageAnalytics[];
  roles: RoleProgress[];
}

// Request payloads

export interface CreateApplicationPayload {
  job_id: string;
  full_name: string;
  email: string;
  phone?: string;
  location?: string;
  skills_summary?: string;
  availability?: string;
  work_authorization?: string;
  work_setup_answer?: string;
  resume_url?: string;
  linkedin_url?: string;
  github_url?: string;
  cover_letter?: string;
}

// A validated PDF or DOCX upload, ready to be stored.
export interface ResumeFile {
  filename: string;
  bytes: Uint8Array;
}

// The only application data the status page shows: no ids, names, notes or other applicants.
export interface PublicApplicationStatus {
  job_title: string;
  status: CandidateStatus;
  applied_at: string;
  updated_at: string;
}

// Candidate portal ------------------------------------------------------------
// Everything below is safe to show to the candidate who owns the application.
// It never carries admin_notes, internal ids for other people, or the raw internal status.

export type CandidateStatus =
  | "received"
  | "in_review"
  | "interview"
  | "offer"
  | "hired"
  | "not_selected"
  | "withdrawn";

export type CandidateEventKind = "submitted" | "status" | "message" | "withdrawn";

export interface CandidateTimelineEvent {
  id: string;
  kind: CandidateEventKind;
  title: string;
  body: string | null;
  created_at: string;
}

// The interview booking as the candidate sees it. The interviewer's email stays internal.
export interface CandidateInterview {
  scheduled_at: string;
  format: InterviewFormat;
  meeting_link: string | null;
  notes: string | null;
}

export interface CandidateApplication {
  id: string;
  job_title: string;
  department: string;
  status: CandidateStatus;
  next_action: string;
  // Set only while the application is in the interview_scheduled stage.
  interview: CandidateInterview | null;
  can_withdraw: boolean;
  applied_at: string;
  updated_at: string;
  // Newest first.
  timeline: CandidateTimelineEvent[];
}

export interface CandidateProfile {
  email: string;
  full_name: string;
  phone: string | null;
  location: string | null;
  skills_summary: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  email_updates: boolean;
  sms_updates: boolean;
  talent_pool: boolean;
  updated_at: string | null;
}

export type UpdateCandidateProfilePayload = Partial<Omit<CandidateProfile, "email" | "updated_at">>;

export interface CandidateOtpRequestPayload {
  email: string;
}

export type CandidateSessionPayload = { email: string; code: string } | { demo: true };

export interface CandidatePortalData {
  profile: CandidateProfile;
  applications: CandidateApplication[];
}

export interface UpdateApplicationPayload {
  status?: ApplicationStatus;
  admin_notes?: string | null;
  // Booking details. Only valid together with, or while in, the interview_scheduled stage.
  interview?: InterviewDetails;
}

export interface CreateJobPayload {
  title: string;
  slug?: string;
  department: string;
  location: string;
  employment_type: EmploymentType;
  work_mode: WorkMode;
  summary?: string;
  description?: string;
  requirements?: string[];
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  status?: JobStatus;
  // Email of the hiring manager who reviews candidates for this role; null clears it.
  hiring_manager_email?: string | null;
}

export type UpdateJobPayload = Partial<CreateJobPayload>;

// Query params

export interface JobListQuery {
  department?: string;
  location?: string;
  work_mode?: WorkMode;
  employment_type?: EmploymentType;
  q?: string;
}

export interface ApplicationListQuery {
  job_id?: string;
  status?: ApplicationStatus;
  // Restricts the list to one "Action Required" queue.
  queue?: ActionQueue;
  // Matches name, email, skills or recruiter notes.
  q?: string;
  recommendation?: Recommendation;
  sort?: ApplicationSort;
  dir?: SortDirection;
  page?: number;
  page_size?: number;
}

// Response envelopes

export interface ApiError {
  error: string;
  // Field name -> message, present on validation failures (HTTP 422).
  fields?: Record<string, string>;
}

export interface ApiData<T> {
  data: T;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  page_size: number;
  total: number;
}

export type ApiResponse<T> = ApiData<T> | ApiError;

export type JobsResponse = ApiData<Job[]>;
export type JobResponse = ApiData<Job>;
export type StaffJobsResponse = ApiData<StaffJob[]>;
export type StaffJobResponse = ApiData<StaffJob>;
export type ApplicationDetailResponse = ApiData<ApplicationDetail>;
export type ActionCountsResponse = ApiData<ActionCounts>;
export type ManagerWorkspaceResponse = ApiData<ManagerWorkspaceData>;
export type ScorecardResponse = ApiData<Scorecard>;
export type LoginResponse = ApiData<StaffUser>;
export type ApplicationsResponse = Paginated<ApplicationWithJob>;
export type CompareResponse = ApiData<ApplicationDetail[]>;
export type AnalyticsResponse = ApiData<RecruitmentAnalytics>;
export type ApplicationResponse = ApiData<ApplicationWithJob>;
export type CreateApplicationResponse = ApiData<{ id: string }>;
export type StatusLookupResponse = ApiData<PublicApplicationStatus[]>;
export type CandidatePortalResponse = ApiData<CandidatePortalData>;
export type CandidateApplicationResponse = ApiData<CandidateApplication>;
export type CandidateProfileResponse = ApiData<CandidateProfile>;
