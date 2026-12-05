import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { computeAnalytics } from "@/lib/analytics";
import { getStore } from "@/lib/store";
import type { AnalyticsResponse } from "@/lib/types";

// Recruiters only: funnel conversion, time in stage and open role progress.
export const GET = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const body: AnalyticsResponse = { data: computeAnalytics(await getStore().getAnalyticsInput()) };
  return ok(body);
});
