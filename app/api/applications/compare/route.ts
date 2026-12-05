import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { getStore } from "@/lib/store";
import type { ApplicationDetail, CompareResponse } from "@/lib/types";
import { validateCompareQuery } from "@/lib/validation";

// Recruiters only: full details and scorecards for two or three applicants, in the order requested.
export const GET = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const parsed = validateCompareQuery(request.nextUrl.searchParams);
  if (!parsed.ok) throw validationError(parsed.fields);

  const store = getStore();
  const details = await Promise.all(parsed.value.map((id) => store.getApplicationDetail(id)));
  if (details.some((detail) => detail === null)) throw new HttpError(404, "Application not found");

  const body: CompareResponse = { data: details as ApplicationDetail[] };
  return ok(body);
});
