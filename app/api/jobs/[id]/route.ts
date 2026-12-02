import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { getRecruiter, requireRecruiter } from "@/lib/auth";
import { getStore } from "@/lib/store";
import type { JobResponse, StaffJobResponse } from "@/lib/types";
import { isUuid, readJsonObject, validateUpdateJob } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => new HttpError(404, "Job not found");

// Public visitors only ever see open jobs; drafts and closed jobs look like 404s.
// Accepts a job id or a slug.
export const GET = route(async (request: NextRequest, { params }: Ctx) => {
  const { id } = await params;
  const recruiter = await getRecruiter(request);
  const job = await getStore().getJob(id, { includeUnpublished: Boolean(recruiter) });
  if (!job) throw notFound();
  const body: JobResponse = { data: job };
  return ok(body);
});

export const PATCH = route(async (request: NextRequest, { params }: Ctx) => {
  await requireRecruiter(request);
  const { id } = await params;
  if (!isUuid(id)) throw notFound();

  const store = getStore();
  const current = await store.getJob(id, { includeUnpublished: true });
  if (!current) throw notFound();

  const parsed = validateUpdateJob(await readJsonObject(request), current);
  if (!parsed.ok) throw validationError(parsed.fields);

  const updated = await store.updateJob(id, parsed.value);
  if (!updated) throw notFound();
  const body: StaffJobResponse = { data: updated };
  return ok(body);
});

// Jobs are never hard-deleted: applications reference them (on delete restrict),
// so DELETE closes the job and keeps its applicants.
export const DELETE = route(async (request: NextRequest, { params }: Ctx) => {
  await requireRecruiter(request);
  const { id } = await params;
  if (!isUuid(id)) throw notFound();

  const closed = await getStore().closeJob(id);
  if (!closed) throw notFound();
  const body: StaffJobResponse = { data: closed };
  return ok(body);
});
