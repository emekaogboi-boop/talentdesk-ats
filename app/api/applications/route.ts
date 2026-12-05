import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { notify } from "@/lib/notifications";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getStore, StoreError } from "@/lib/store";
import type { ApplicationsResponse, CreateApplicationPayload, CreateApplicationResponse } from "@/lib/types";
import {
  readApplicationSubmission,
  validateApplicationListQuery,
  validateCreateApplication,
  validateResumeFile,
} from "@/lib/validation";

// A failed notification must never turn a saved application into an error response.
async function notifyReceived(id: string, payload: CreateApplicationPayload) {
  try {
    const job = await getStore().getJob(payload.job_id);
    await notify({
      type: "application_received",
      application: {
        id,
        candidate_name: payload.full_name,
        candidate_email: payload.email,
        job_title: job?.title ?? "the role",
      },
    });
  } catch (error) {
    console.error("[talentdesk] could not send the application receipt notification:", error);
  }
}

// Public: submit an application as JSON or multipart form data (with an optional PDF resume).
// Only the new application's id is returned.
export const POST = route(async (request: NextRequest) => {
  rateLimit(`apply:${clientIp(request)}`, 10, 60 * 60 * 1000);

  const { fields, resume } = await readApplicationSubmission(request);
  const parsed = validateCreateApplication(fields);
  const parsedResume = resume ? await validateResumeFile(resume) : null;

  const errors = {
    ...(parsed.ok ? {} : parsed.fields),
    ...(parsedResume?.ok === false ? parsedResume.fields : {}),
  };
  if (!parsed.ok || parsedResume?.ok === false) throw validationError(errors);

  try {
    const created = await getStore().createApplication(parsed.value, parsedResume?.value);
    await notifyReceived(created.id, parsed.value);
    const body: CreateApplicationResponse = { data: created };
    return ok(body, 201);
  } catch (error) {
    if (error instanceof StoreError && error.code === "job_unavailable") {
      throw new HttpError(404, "This job is not accepting applications");
    }
    if (error instanceof StoreError && error.code === "conflict") {
      // Answering "already applied" would let anyone check whether a given
      // email has applied for a role, so duplicates look like a normal success.
      const body: CreateApplicationResponse = { data: { id: randomUUID() } };
      return ok(body, 201);
    }
    throw error;
  }
});

// Recruiters only.
export const GET = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const parsed = validateApplicationListQuery(request.nextUrl.searchParams);
  if (!parsed.ok) throw validationError(parsed.fields);

  const { data, total } = await getStore().listApplications(parsed.value);
  const body: ApplicationsResponse = {
    data,
    total,
    page: parsed.value.page,
    page_size: parsed.value.page_size,
  };
  return ok(body);
});
