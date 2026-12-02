import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { clearCandidateCookie, setCandidateCookie } from "@/lib/candidate-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { DEMO_CANDIDATE_EMAIL, getStore } from "@/lib/store";
import { readJsonObject, validateCandidateSession } from "@/lib/validation";

// Sign in with the email you applied with, or (demo store only) as the sample candidate.
// Like /api/status, this only proves you know the email. Put a magic link or one-time code
// in front of it before using it with real candidate data.
export const POST = route(async (request: NextRequest) => {
  rateLimit(`portal-ip:${clientIp(request)}`, 20, 15 * 60 * 1000);

  const parsed = validateCandidateSession(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);

  const store = getStore();
  let email: string;
  if ("demo" in parsed.value) {
    if (store.mode !== "demo") throw new HttpError(404, "Demo candidate login isn't available");
    email = DEMO_CANDIDATE_EMAIL;
  } else {
    email = parsed.value.email;
    rateLimit(`portal-email:${email}`, 10, 60 * 60 * 1000);
    if ((await store.listCandidateApplications(email)).length === 0) {
      throw new HttpError(404, "We couldn't find an application for that email");
    }
  }

  const response = ok({ data: { email } });
  setCandidateCookie(response, email);
  return response;
});

export const DELETE = route(async () => {
  const response = ok({ data: { signed_out: true } });
  clearCandidateCookie(response);
  return response;
});
