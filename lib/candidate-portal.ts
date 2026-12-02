import type {
  ApplicationStatus,
  CandidateApplication,
  CandidateStatus,
  CandidateTimelineEvent,
} from "./types";

// The one place that decides what candidates are told about an internal status.
// Add new internal statuses here and nowhere else. Internal-only steps (a manager looking at
// the profile, a shortlist, an offer still waiting for approval) never get their own label.
const STATUS_MAP: Record<ApplicationStatus, CandidateStatus> = {
  new: "received",
  screening: "in_review",
  recruiter_review: "in_review",
  manager_review: "in_review",
  shortlisted: "in_review",
  interview_scheduled: "interview",
  interview_completed: "interview",
  offer_pending: "interview",
  offer_sent: "offer",
  hired: "hired",
  rejected: "not_selected",
  withdrawn: "withdrawn",
};

export const CANDIDATE_STATUS_LABELS: Record<CandidateStatus, string> = {
  received: "Application received",
  in_review: "In review",
  interview: "Interview stage",
  offer: "Offer stage",
  hired: "Hired",
  not_selected: "Not selected",
  withdrawn: "Withdrawn",
};

const NEXT_ACTIONS: Record<CandidateStatus, string> = {
  received: "Nothing needed from you. The hiring team will take a first look within a few business days.",
  in_review: "Nothing needed from you. We'll email you as soon as the team has made a decision on next steps.",
  interview: "Watch your inbox for interview scheduling details and reply to confirm a time.",
  offer: "Watch your inbox for your offer details, then reply to your recruiter with any questions.",
  hired: "Welcome aboard! Your recruiter will send onboarding steps shortly.",
  not_selected: "No action needed. You're welcome to apply to other open roles.",
  withdrawn: "No action needed. Contact the recruiting team if you change your mind.",
};

const WITHDRAWABLE = new Set<CandidateStatus>(["received", "in_review", "interview", "offer"]);

export const CANDIDATE_STATUS_STEPS: CandidateStatus[] = ["received", "in_review", "interview", "offer", "hired"];

export function toCandidateStatus(status: ApplicationStatus): CandidateStatus {
  return STATUS_MAP[status];
}

// Moving between two internal stages that look the same to the candidate adds no timeline entry.
export function isCandidateVisibleChange(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return toCandidateStatus(from) !== toCandidateStatus(to);
}

// Text for the timeline entry written whenever an application moves to a new stage.
export function statusEventText(status: ApplicationStatus): { title: string; body: string } {
  const mapped = toCandidateStatus(status);
  const title = CANDIDATE_STATUS_LABELS[mapped];
  const bodies: Record<CandidateStatus, string> = {
    received: "We've received your application.",
    in_review: "Someone on the hiring team is reading through your application.",
    interview: "You've been moved to the interview stage.",
    offer: "The team is preparing an offer for you.",
    hired: "Congratulations, you got the job!",
    not_selected: "The team decided not to move forward with this application. Thank you for your time.",
    withdrawn: "You withdrew this application.",
  };
  return { title, body: bodies[mapped] };
}

interface ApplicationSource {
  id: string;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}

// Builds the candidate-facing view from an application row. Only the fields listed here
// ever leave the server, so internal notes can't leak by accident.
export function toCandidateApplication(
  app: ApplicationSource,
  job: { title: string; department: string },
  timeline: CandidateTimelineEvent[],
): CandidateApplication {
  const status = toCandidateStatus(app.status);
  return {
    id: app.id,
    job_title: job.title,
    department: job.department,
    status,
    next_action: NEXT_ACTIONS[status],
    can_withdraw: WITHDRAWABLE.has(status),
    applied_at: app.created_at,
    updated_at: app.updated_at,
    timeline: timeline
      .map(({ id, kind, title, body, created_at }) => ({ id, kind, title, body, created_at }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

export function canWithdraw(status: ApplicationStatus): boolean {
  return WITHDRAWABLE.has(toCandidateStatus(status));
}
