import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api";
import { requireCandidate } from "@/lib/candidate-session";
import { getStore } from "@/lib/store";
import type { CandidatePortalResponse } from "@/lib/types";

// Signed-in candidate: their own applications (candidate-facing shape) plus their saved profile.
export const GET = route(async (request: NextRequest) => {
  const email = requireCandidate(request);
  const store = getStore();
  const [applications, profile] = await Promise.all([
    store.listCandidateApplications(email),
    store.getCandidateProfile(email),
  ]);
  const body: CandidatePortalResponse = { data: { profile, applications } };
  return ok(body);
});
