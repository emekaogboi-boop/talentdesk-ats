import type {
  ActionQueue,
  ApiError,
  ApplicationStatus,
  EmploymentType,
  Job,
  JobStatus,
  WorkMode,
} from "./types";

export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  // FormData sets its own multipart boundary header.
  if (init.body !== undefined && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  } catch {
    if (init.signal?.aborted) {
      throw new ClientApiError(0, "The request timed out. Please try again.");
    }
    throw new ClientApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  const body = (await response.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!response.ok) {
    throw new ClientApiError(
      response.status,
      body?.error ?? "Something went wrong. Please try again.",
      body?.fields,
    );
  }
  return body as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: "Draft",
  open: "Open",
  closed: "Closed",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: "New",
  screening: "Screening",
  recruiter_review: "Recruiter review",
  manager_review: "Manager review",
  shortlisted: "Shortlisted",
  interview_scheduled: "Interview scheduled",
  interview_completed: "Interview completed",
  offer_pending: "Offer pending",
  offer_sent: "Offer sent",
  hired: "Hired",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const ACTION_QUEUE_LABELS: Record<ActionQueue, string> = {
  review: "New Applications Awaiting Review",
  feedback: "Pending Manager Feedback",
  offers: "Offers Awaiting Decision",
};

function formatMoney(amount: number, currency: string, compact: boolean): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      maximumFractionDigits: compact ? 1 : 0,
    }).format(amount);
  } catch {
    return `${amount}`;
  }
}

export function formatSalary(job: Pick<Job, "salary_min" | "salary_max" | "salary_currency">): string | null {
  const { salary_min: min, salary_max: max, salary_currency: currency } = job;
  if (min === null && max === null) return null;
  if (min !== null && max !== null) {
    return min === max
      ? formatMoney(min, currency, true)
      : `${formatMoney(min, currency, true)} – ${formatMoney(max, currency, true)}`;
  }
  return min !== null ? `From ${formatMoney(min, currency, true)}` : `Up to ${formatMoney(max as number, currency, true)}`;
}

const FEATURED_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

// Roles published in the last two weeks get the brass accent on the careers board.
export function isFeaturedRole(job: Pick<Job, "published_at">, now: number = Date.now()): boolean {
  if (!job.published_at) return false;
  return now - Date.parse(job.published_at) <= FEATURED_WINDOW_MS;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
