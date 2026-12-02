import type { NextRequest } from "next/server";
import { ok, route, validationError } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { getStore, type AdminJobListQuery } from "@/lib/store";
import { JOB_STATUSES, type JobsResponse, type StaffJobResponse, type StaffJobsResponse } from "@/lib/types";
import { readJsonObject, validateCreateJob, validateJobListQuery } from "@/lib/validation";

// Public: open jobs only. Recruiters may add ?status=draft|open|closed|all to see the rest
// (and get the hiring manager assignment too).
export const GET = route(async (request: NextRequest) => {
  const params = request.nextUrl.searchParams;
  const parsed = validateJobListQuery(params);
  if (!parsed.ok) throw validationError(parsed.fields);

  const query: AdminJobListQuery = { ...parsed.value };
  const requested = params.get("status");
  if (requested !== null) {
    await requireRecruiter(request);
    if (requested !== "all" && !(JOB_STATUSES as readonly string[]).includes(requested)) {
      throw validationError({ status: `Must be one of: ${[...JOB_STATUSES, "all"].join(", ")}` });
    }
    query.status = requested as AdminJobListQuery["status"];
    const staffBody: StaffJobsResponse = { data: await getStore().listStaffJobs(query) };
    return ok(staffBody);
  }

  const body: JobsResponse = { data: await getStore().listJobs(query) };
  return ok(body);
});

export const POST = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const parsed = validateCreateJob(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);

  const body: StaffJobResponse = { data: await getStore().createJob(parsed.value) };
  return ok(body, 201);
});
