import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { getRecruiter, requireRecruiter } from "@/lib/auth";
import { getCandidateEmail } from "@/lib/candidate-session";
import { getStore } from "@/lib/store";
import type {
  ApplicationDetailResponse,
  ApplicationResponse,
  CandidateApplicationResponse,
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
// - Recruiters can change the stage (any of APPLICATION_STATUSES) and/or the internal notes.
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

  const updated = await getStore().updateApplication(id, parsed.value, recruiter as StaffUser);
  if (!updated) throw new HttpError(404, "Application not found");
  const response: ApplicationResponse = { data: updated };
  return ok(response);
});
