import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { getStore } from "@/lib/store";
import type { ActionCountsResponse } from "@/lib/types";

// Recruiters only: counts behind the "Action Required" bar.
export const GET = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const body: ActionCountsResponse = { data: await getStore().countActionQueues() };
  return ok(body);
});
