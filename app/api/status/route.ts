import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api";
import { requireCandidate } from "@/lib/candidate-session";
import { getStore } from "@/lib/store";
import type { StatusLookupResponse } from "@/lib/types";

// Signed-in candidate (email code verified): role title, stage and dates for their own applications only.
export const GET = route(async (request: NextRequest) => {
  const email = requireCandidate(request);
  const body: StatusLookupResponse = { data: await getStore().lookupStatus(email) };
  return ok(body);
});
