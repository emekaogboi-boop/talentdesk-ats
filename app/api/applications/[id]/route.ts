import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { getRecruiter, requireRecruiter } from "@/lib/auth";
import { getCandidateEmail } from "@/lib/candidate-session";
import { notify } from "@/lib/notifications";
import { getStore } from "@/lib/store";
import type {
  ApplicationDetailResponse,
  ApplicationResponse,
  ApplicationStatus,
  ApplicationWithJob,
  CandidateApplicationResponse,
  InterviewDetails,
  StaffUser,
} from "@/lib/types";
import { isUuid, readJsonObject, validateUpdateApplication, validateWithdraw } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

// Recruiters only: the application with its scorecards and audit log.
export const GET = route(async (request: NextRequest, { params }: Ctx) => {
  await requireRecruiter(request);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Application not found");

  const detail = await getStore().getApplicationDetail(id);
  if (!detail) throw new HttpError(404, "Application not found");
  const response: ApplicationDetailResponse = { data: detail };
  return ok(response);
});

// Two callers share PATCH:
// - Recruiters can change the stage (any of APPLICATION_STATUSES), the internal notes and, for the
//   interview_scheduled stage, the interview booking.
// - Signed-in candidates can only send { "status": "withdrawn" } for their own application. Anything else is
//   rejected, and an application that isn't theirs looks the same as one that doesn't exist.
export const PATCH = route(async (request: NextRequest, { params }: Ctx) => {
  const recruiter = await getRecruiter(request);
  const candidateEmail = recruiter ? null : getCandidateEmail(request);
  if (!recruiter && !candidateEmail) throw new HttpError(401, "Authentication required");

  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Application not found");
  const body = await readJsonObject(request);

  if (candidateEmail) {
    const withdrawal = validateWithdraw(body);
    if (!withdrawal.ok) throw validationError(withdrawal.fields);
    const withdrawn = await getStore().withdrawApplication(id, candidateEmail);
    if (!withdrawn) throw new HttpError(404, "Application not found");
    const response: CandidateApplicationResponse = { data: withdrawn };
    return ok(response);
  }

  const parsed = validateUpdateApplication(body);
  if (!parsed.ok) throw validationError(parsed.fields);

  const result = await getStore().updateApplication(id, parsed.value, recruiter as StaffUser);
  if (!result) throw new HttpError(404, "Application not found");
  const { application, previous_status: previous } = result;

  await notifyUpdate(application, previous, parsed.value.interview);
  const response: ApplicationResponse = { data: application };
  return ok(response);
});

// One notification per change: an interview booking, or else a plain stage move. Failures are logged only.
async function notifyUpdate(
  application: ApplicationWithJob,
  previous: ApplicationStatus,
  interview: InterviewDetails | undefined,
) {
  const details = {
    id: application.id,
    candidate_name: application.full_name,
    candidate_email: application.email,
    job_title: application.job.title,
  };
  try {
    if (interview) {
      await notify({
        type: "interview_scheduled",
        application: details,
        from_status: previous,
        to_status: application.status,
        interview,
      });
    } else if (application.status !== previous) {
      await notify({
        type: "stage_changed",
        application: details,
        from_status: previous,
        to_status: application.status,
      });
    }
  } catch (error) {
    console.error("[talentdesk] could not send the stage change notification:", error);
  }
}
