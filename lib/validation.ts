import {
  ACTION_QUEUES,
  APPLICATION_SORTS,
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  INTERVIEW_FORMATS,
  JOB_STATUSES,
  MAX_COMPARE_CANDIDATES,
  MAX_RESUME_BYTES,
  RECOMMENDATIONS,
  resumeExtension,
  SORT_DIRECTIONS,
  WORK_MODES,
  type ApplicationListQuery,
  type CandidateOtpRequestPayload,
  type CandidateSessionPayload,
  type CreateApplicationPayload,
  type CreateJobPayload,
  type InterviewDetails,
  type Job,
  type JobListQuery,
  type ResumeFile,
  type ScorecardPayload,
  type UpdateApplicationPayload,
  type UpdateCandidateProfilePayload,
  type UpdateJobPayload,
} from "./types";

export type FieldErrors = Record<string, string>;
export type Validation<T> = { ok: true; value: T } | { ok: false; fields: FieldErrors };

type Raw = Record<string, unknown>;

export const MAX_BODY_BYTES = 64 * 1024;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9][0-9\s().-]*$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Everything except tab, newline and carriage return.
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// Search terms end up inside PostgREST filter strings, so keep them boring.
const UNSAFE_SEARCH_RE = /[^\p{L}\p{N}\s@.+-]/gu;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

// Reads typed fields from an untrusted object and collects one error per field.
// Unknown keys are never copied, so callers can't mass-assign columns.
class Reader {
  readonly errors: FieldErrors = {};

  constructor(private readonly src: Raw) {}

  private present(key: string): boolean {
    return this.src[key] !== undefined;
  }

  private fail(key: string, message: string): undefined {
    this.errors[key] ??= message;
    return undefined;
  }

  string(key: string, max: number, { min = 1, required = true } = {}): string | undefined {
    const raw = this.src[key];
    if (raw === undefined || raw === null) {
      if (required) this.fail(key, "Required");
      return undefined;
    }
    if (typeof raw !== "string") return this.fail(key, "Must be a string");
    const value = raw.replace(CONTROL_CHARS_RE, "").trim();
    if (value.length < min) return this.fail(key, min <= 1 ? "Required" : `Must be at least ${min} characters`);
    if (value.length > max) return this.fail(key, `Must be at most ${max} characters`);
    return value;
  }

  // undefined = not sent, null = sent but empty (clears the value).
  optionalString(key: string, max: number): string | null | undefined {
    if (!this.present(key)) return undefined;
    const raw = this.src[key];
    if (raw === null) return null;
    if (typeof raw !== "string") return this.fail(key, "Must be a string");
    const value = raw.replace(CONTROL_CHARS_RE, "").trim();
    if (value === "") return null;
    if (value.length > max) return this.fail(key, `Must be at most ${max} characters`);
    return value;
  }

  email(key: string): string | undefined {
    const value = this.string(key, 254);
    if (value === undefined) return undefined;
    if (!EMAIL_RE.test(value)) return this.fail(key, "Enter a valid email address");
    return value.toLowerCase();
  }

  // undefined = not sent, null = sent but empty (clears the value).
  optionalEmail(key: string): string | null | undefined {
    const value = this.optionalString(key, 254);
    if (!value) return value;
    if (!EMAIL_RE.test(value)) return this.fail(key, "Enter a valid email address");
    return value.toLowerCase();
  }

  rating(key: string): number | undefined {
    const raw = this.src[key];
    if (raw === undefined || raw === null) return this.fail(key, "Required");
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > 5) {
      return this.fail(key, "Must be a whole number from 1 to 5");
    }
    return raw;
  }

  phone(key: string): string | null | undefined {
    const value = this.optionalString(key, 40);
    if (value && !PHONE_RE.test(value)) return this.fail(key, "Enter a valid phone number");
    return value;
  }

  url(key: string): string | null | undefined {
    const value = this.optionalString(key, 2048);
    if (!value) return value;
    try {
      const { protocol } = new URL(value);
      if (protocol === "http:" || protocol === "https:") return value;
    } catch {
      // falls through to the error below
    }
    return this.fail(key, "Must be a valid http(s) URL");
  }

  oneOf<T extends string>(key: string, list: readonly T[], required = true): T | undefined {
    const raw = this.src[key];
    if (raw === undefined) {
      if (required) this.fail(key, "Required");
      return undefined;
    }
    if (!isOneOf(list, raw)) return this.fail(key, `Must be one of: ${list.join(", ")}`);
    return raw;
  }

  boolean(key: string): boolean | undefined {
    if (!this.present(key)) return undefined;
    const raw = this.src[key];
    if (typeof raw !== "boolean") return this.fail(key, "Must be true or false");
    return raw;
  }

  nullableInt(key: string, max: number): number | null | undefined {
    if (!this.present(key)) return undefined;
    const raw = this.src[key];
    if (raw === null) return null;
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0 || raw > max) {
      return this.fail(key, `Must be a whole number between 0 and ${max}`);
    }
    return raw;
  }

  stringList(key: string, maxItems: number, maxLength: number): string[] | undefined {
    if (!this.present(key)) return undefined;
    const raw = this.src[key];
    if (!Array.isArray(raw)) return this.fail(key, "Must be a list of strings");
    if (raw.length > maxItems) return this.fail(key, `At most ${maxItems} items`);
    const items: string[] = [];
    for (const item of raw) {
      if (typeof item !== "string") return this.fail(key, "Must be a list of strings");
      const value = item.replace(CONTROL_CHARS_RE, "").trim();
      if (value.length > maxLength) return this.fail(key, `Each item must be at most ${maxLength} characters`);
      if (value) items.push(value);
    }
    return items;
  }

  slug(key: string): string | undefined {
    const value = this.string(key, 100, { min: 3, required: false });
    if (value !== undefined && !SLUG_RE.test(value)) {
      return this.fail(key, "Use lowercase letters, numbers and single hyphens");
    }
    return value;
  }

  currency(key: string): string | undefined {
    if (!this.present(key)) return undefined;
    const raw = this.src[key];
    const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
    if (!CURRENCY_RE.test(value)) return this.fail(key, "Must be a 3-letter currency code like USD");
    return value;
  }
}

function finish<T>(reader: Reader, value: T): Validation<T> {
  return Object.keys(reader.errors).length > 0
    ? { ok: false, fields: reader.errors }
    : { ok: true, value };
}

function stripUndefined<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

function checkSalaryRange(reader: Reader, min: number | null | undefined, max: number | null | undefined) {
  if (typeof min === "number" && typeof max === "number" && min > max) {
    reader.errors.salary_max ??= "Must be greater than or equal to salary_min";
  }
}

// Request bodies --------------------------------------------------------------

export class BodyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 413,
  ) {
    super(message);
  }
}

// Reads a JSON object body with a hard size cap.
export async function readJsonObject(request: Request): Promise<Raw> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new BodyError("Request body is too large", 413);

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new BodyError("Request body is too large", 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BodyError("Request body must be valid JSON", 400);
  }
  if (!isRecord(parsed)) throw new BodyError("Request body must be a JSON object", 400);
  return parsed;
}

export function validateLogin(body: Raw): Validation<{ email: string; password: string }> {
  const r = new Reader(body);
  const email = r.email("email");
  // Passwords are never trimmed or altered.
  const password = typeof body.password === "string" ? body.password : undefined;
  if (!password) r.errors.password = "Required";
  else if (password.length > 256) r.errors.password = "Must be at most 256 characters";
  return finish(r, { email: email ?? "", password: password ?? "" });
}

export function validateCreateApplication(body: Raw): Validation<CreateApplicationPayload> {
  const r = new Reader(body);
  const jobId = r.string("job_id", 36);
  if (jobId !== undefined && !isUuid(jobId)) r.errors.job_id = "Must be a valid job id";

  const payload: CreateApplicationPayload = {
    job_id: jobId ?? "",
    full_name: r.string("full_name", 120, { min: 2 }) ?? "",
    email: r.email("email") ?? "",
    phone: r.phone("phone") ?? undefined,
    location: r.optionalString("location", 150) ?? undefined,
    skills_summary: r.optionalString("skills_summary", 2000) ?? undefined,
    availability: r.optionalString("availability", 200) ?? undefined,
    work_authorization: r.optionalString("work_authorization", 200) ?? undefined,
    work_setup_answer: r.optionalString("work_setup_answer", 200) ?? undefined,
    resume_url: r.url("resume_url") ?? undefined,
    linkedin_url: r.url("linkedin_url") ?? undefined,
    github_url: r.url("github_url") ?? undefined,
    cover_letter: r.optionalString("cover_letter", 5000) ?? undefined,
  };
  return finish(r, stripUndefined(payload));
}

// Resume uploads ----------------------------------------------------------------

const PDF_HEADER_RE = /^%PDF-[12]\.\d/; // "%PDF-1.7", "%PDF-2.0"
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // DOCX files are zip archives
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
// Bidi overrides and zero-width characters can disguise a file's real extension.
const INVISIBLE_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

function cleanFilename(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").normalize("NFKC");
  const cleaned = base
    .replace(CONTROL_CHARS_RE, "")
    .replace(INVISIBLE_CHARS_RE, "")
    .replace(/["<>:|?*;]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(-120);
  if (/\.pdf$/i.test(cleaned) && cleaned.length > 4) return cleaned;
  if (/\.docx$/i.test(cleaned) && cleaned.length > 5) return cleaned;
  return `resume.${resumeExtension(base)}`;
}

function hasResumeSignature(bytes: Uint8Array, extension: "pdf" | "docx"): boolean {
  if (extension === "docx") return ZIP_MAGIC.every((byte, i) => bytes[i] === byte);
  return PDF_HEADER_RE.test(String.fromCharCode(...bytes.subarray(0, 8)));
}

export async function validateResumeFile(file: File): Promise<Validation<ResumeFile>> {
  const fail = (message: string): Validation<ResumeFile> => ({ ok: false, fields: { resume: message } });

  if (file.size === 0) return fail("The file is empty");
  if (file.size > MAX_RESUME_BYTES) return fail("Resume must be 5 MB or smaller");
  if (!/\.(pdf|docx)$/i.test(file.name)) return fail("Resume must be a .pdf or .docx file");

  const bytes = new Uint8Array(await file.arrayBuffer());
  // The extension and MIME type come from the client, so check the real content too.
  if (!hasResumeSignature(bytes, resumeExtension(file.name))) return fail("This doesn't look like a valid PDF or DOCX file");
  return { ok: true, value: { filename: cleanFilename(file.name), bytes } };
}

export interface ApplicationSubmission {
  fields: Raw;
  resume: File | null;
}

// Accepts the application as JSON or as multipart/form-data (when a resume is attached).
// Both are read with a hard size cap, even when Content-Length is missing or wrong.
export async function readApplicationSubmission(request: Request): Promise<ApplicationSubmission> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return { fields: await readJsonObject(request), resume: null };
  }

  const limit = MAX_RESUME_BYTES + MULTIPART_OVERHEAD_BYTES;
  if (Number(request.headers.get("content-length") ?? 0) > limit) {
    throw new BodyError("Request body is too large", 413);
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > limit) {
        await reader.cancel();
        throw new BodyError("Request body is too large", 413);
      }
      chunks.push(value);
    }
  }

  let form: FormData;
  try {
    form = await new Response(new Blob(chunks as BlobPart[]), { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new BodyError("Request body must be valid form data", 400);
  }

  const fields: Raw = {};
  let resume: File | null = null;
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") fields[key] = value;
    else if (key === "resume" && value.size > 0) resume = value;
  }
  return { fields, resume };
}

export function validateScorecard(body: Raw): Validation<ScorecardPayload> {
  const r = new Reader(body);
  const payload: ScorecardPayload = {
    technical: r.rating("technical") ?? 0,
    communication: r.rating("communication") ?? 0,
    problem_solving: r.rating("problem_solving") ?? 0,
    recommendation: r.oneOf("recommendation", RECOMMENDATIONS) ?? "no_hire",
    summary: r.string("summary", 3000, { min: 10 }) ?? "",
  };
  return finish(r, payload);
}

const INTERVIEW_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
// Clocks drift, so a booking a few seconds in the past still counts as "now".
const INTERVIEW_GRACE_MS = 60_000;

// Reads the optional nested interview object. Errors are reported as "interview.<field>".
function readInterview(raw: unknown, errors: FieldErrors): InterviewDetails | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    errors.interview = "Must be an object";
    return undefined;
  }
  const r = new Reader(raw);
  const scheduledAt = r.string("scheduled_at", 40);
  const format = r.oneOf("format", INTERVIEW_FORMATS);
  const interviewer = r.email("interviewer_email");
  const link = r.url("meeting_link");
  const notes = r.optionalString("notes", 1000);

  let isoTime: string | undefined;
  if (scheduledAt !== undefined) {
    const time = INTERVIEW_TIME_RE.test(scheduledAt) ? Date.parse(scheduledAt) : Number.NaN;
    if (Number.isNaN(time)) r.errors.scheduled_at = "Enter a date and time with a timezone, like 2027-03-04T15:00:00Z";
    else if (time < Date.now() - INTERVIEW_GRACE_MS) r.errors.scheduled_at = "Must be in the future";
    else isoTime = new Date(time).toISOString();
  }

  for (const [key, message] of Object.entries(r.errors)) errors[`interview.${key}`] = message;
  if (!isoTime || !format || !interviewer || Object.keys(r.errors).length > 0) return undefined;
  return { scheduled_at: isoTime, format, interviewer_email: interviewer, meeting_link: link ?? null, notes: notes ?? null };
}

export function validateUpdateApplication(body: Raw): Validation<UpdateApplicationPayload> {
  const r = new Reader(body);
  const payload: UpdateApplicationPayload = {
    status: r.oneOf("status", APPLICATION_STATUSES, false),
    admin_notes: r.optionalString("admin_notes", 5000),
    interview: readInterview(body.interview, r.errors),
  };
  if (payload.interview && payload.status !== undefined && payload.status !== "interview_scheduled") {
    r.errors.interview = "Interview details can only be saved with the Interview scheduled stage";
  }
  const value = stripUndefined(payload);
  if (Object.keys(value).length === 0 && Object.keys(r.errors).length === 0) {
    r.errors.status = "Send status, admin_notes or interview";
  }
  return finish(r, value);
}

// Candidates may only withdraw. Anything else in the body (status values, admin_notes) is rejected.
export function validateWithdraw(body: Raw): Validation<{ status: "withdrawn" }> {
  const r = new Reader(body);
  r.oneOf("status", ["withdrawn"] as const);
  for (const key of Object.keys(body)) {
    if (key !== "status") r.errors[key] = "Candidates can only withdraw an application";
  }
  return finish(r, { status: "withdrawn" });
}

export function validateCandidateSession(body: Raw): Validation<CandidateSessionPayload> {
  if (body.demo === true) return { ok: true, value: { demo: true } };
  const r = new Reader(body);
  const email = r.email("email") ?? "";
  const rawCode = typeof body.code === "string" ? body.code.replace(/\s+/g, "") : "";
  if (!/^\d{6}$/.test(rawCode)) r.errors.code ??= "Enter the 6-digit code";
  return finish(r, { email, code: rawCode });
}

export function validateCandidateOtpRequest(body: Raw): Validation<CandidateOtpRequestPayload> {
  const r = new Reader(body);
  return finish(r, { email: r.email("email") ?? "" });
}

export function validateCandidateProfile(body: Raw): Validation<UpdateCandidateProfilePayload> {
  const r = new Reader(body);
  const payload: UpdateCandidateProfilePayload = {
    full_name: r.string("full_name", 120, { min: 2, required: false }),
    phone: r.phone("phone"),
    location: r.optionalString("location", 150),
    skills_summary: r.optionalString("skills_summary", 2000),
    linkedin_url: r.url("linkedin_url"),
    github_url: r.url("github_url"),
    email_updates: r.boolean("email_updates"),
    sms_updates: r.boolean("sms_updates"),
    talent_pool: r.boolean("talent_pool"),
  };
  const value = stripUndefined(payload);
  if (Object.keys(value).length === 0 && Object.keys(r.errors).length === 0) {
    r.errors.body = "Send at least one field to update";
  }
  return finish(r, value);
}

export function validateCreateJob(body: Raw): Validation<CreateJobPayload> {
  const r = new Reader(body);
  const salaryMin = r.nullableInt("salary_min", 100_000_000);
  const salaryMax = r.nullableInt("salary_max", 100_000_000);
  checkSalaryRange(r, salaryMin, salaryMax);

  const payload: CreateJobPayload = {
    title: r.string("title", 150, { min: 3 }) ?? "",
    slug: r.slug("slug"),
    department: r.string("department", 100) ?? "",
    location: r.string("location", 150) ?? "",
    employment_type: r.oneOf("employment_type", EMPLOYMENT_TYPES) ?? "full_time",
    work_mode: r.oneOf("work_mode", WORK_MODES) ?? "onsite",
    summary: r.string("summary", 500, { min: 0, required: false }),
    description: r.string("description", 20_000, { min: 0, required: false }),
    requirements: r.stringList("requirements", 50, 300),
    salary_min: salaryMin,
    salary_max: salaryMax,
    salary_currency: r.currency("salary_currency"),
    status: r.oneOf("status", JOB_STATUSES, false),
    hiring_manager_email: r.optionalEmail("hiring_manager_email"),
  };
  return finish(r, stripUndefined(payload));
}

// `current` lets us check the salary range against values that aren't in the patch.
export function validateUpdateJob(body: Raw, current: Job): Validation<UpdateJobPayload> {
  const r = new Reader(body);
  const salaryMin = r.nullableInt("salary_min", 100_000_000);
  const salaryMax = r.nullableInt("salary_max", 100_000_000);

  const payload: UpdateJobPayload = {
    title: r.string("title", 150, { min: 3, required: false }),
    slug: r.slug("slug"),
    department: r.string("department", 100, { required: false }),
    location: r.string("location", 150, { required: false }),
    employment_type: r.oneOf("employment_type", EMPLOYMENT_TYPES, false),
    work_mode: r.oneOf("work_mode", WORK_MODES, false),
    summary: r.string("summary", 500, { min: 0, required: false }),
    description: r.string("description", 20_000, { min: 0, required: false }),
    requirements: r.stringList("requirements", 50, 300),
    salary_min: salaryMin,
    salary_max: salaryMax,
    salary_currency: r.currency("salary_currency"),
    status: r.oneOf("status", JOB_STATUSES, false),
    hiring_manager_email: r.optionalEmail("hiring_manager_email"),
  };

  checkSalaryRange(
    r,
    salaryMin === undefined ? current.salary_min : salaryMin,
    salaryMax === undefined ? current.salary_max : salaryMax,
  );

  const value = stripUndefined(payload);
  if (Object.keys(value).length === 0 && Object.keys(r.errors).length === 0) {
    r.errors.body = "Send at least one field to update";
  }
  return finish(r, value);
}

// Query strings ---------------------------------------------------------------

export function cleanSearchTerm(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const value = raw.replace(UNSAFE_SEARCH_RE, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return value || undefined;
}

export function validateJobListQuery(params: URLSearchParams): Validation<JobListQuery> {
  const r = new Reader({
    department: params.get("department") ?? undefined,
    location: params.get("location") ?? undefined,
    work_mode: params.get("work_mode") ?? undefined,
    employment_type: params.get("employment_type") ?? undefined,
  });
  const query: JobListQuery = {
    department: r.string("department", 100, { required: false }),
    location: r.string("location", 150, { required: false }),
    work_mode: r.oneOf("work_mode", WORK_MODES, false),
    employment_type: r.oneOf("employment_type", EMPLOYMENT_TYPES, false),
    q: cleanSearchTerm(params.get("q")),
  };
  return finish(r, stripUndefined(query));
}

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export function validateApplicationListQuery(
  params: URLSearchParams,
): Validation<Required<Pick<ApplicationListQuery, "page" | "page_size">> & ApplicationListQuery> {
  const r = new Reader({
    job_id: params.get("job_id") ?? undefined,
    status: params.get("status") ?? undefined,
    queue: params.get("queue") ?? undefined,
    recommendation: params.get("recommendation") ?? undefined,
    sort: params.get("sort") ?? undefined,
    dir: params.get("dir") ?? undefined,
  });

  const jobId = r.string("job_id", 36, { required: false });
  if (jobId !== undefined && !isUuid(jobId)) r.errors.job_id = "Must be a valid job id";

  const readInt = (key: string, fallback: number, min: number, max: number) => {
    const raw = params.get(key);
    if (raw === null || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      r.errors[key] = `Must be a whole number between ${min} and ${max}`;
      return fallback;
    }
    return n;
  };

  const query = {
    job_id: jobId,
    status: r.oneOf("status", APPLICATION_STATUSES, false),
    queue: r.oneOf("queue", ACTION_QUEUES, false),
    recommendation: r.oneOf("recommendation", RECOMMENDATIONS, false),
    sort: r.oneOf("sort", APPLICATION_SORTS, false),
    dir: r.oneOf("dir", SORT_DIRECTIONS, false),
    q: cleanSearchTerm(params.get("q")),
    page: readInt("page", 1, 1, 100_000),
    page_size: readInt("page_size", DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
  };
  return finish(r, stripUndefined(query));
}

// "?ids=a,b,c": two or three distinct application ids.
export function validateCompareQuery(params: URLSearchParams): Validation<string[]> {
  const ids = [
    ...new Set(
      (params.get("ids") ?? "")
        .split(",")
        .map((id) => id.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (ids.length < 2 || ids.length > MAX_COMPARE_CANDIDATES) {
    return { ok: false, fields: { ids: `Choose 2 to ${MAX_COMPARE_CANDIDATES} applicants to compare` } };
  }
  if (!ids.every(isUuid)) return { ok: false, fields: { ids: "Every id must be a valid application id" } };
  return { ok: true, value: ids };
}
