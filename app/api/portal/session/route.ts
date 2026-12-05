import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { hashOtp } from "@/lib/candidate-otp";
import { clearCandidateCookie, setCandidateCookie } from "@/lib/candidate-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { DEMO_CANDIDATE_EMAIL, getStore } from "@/lib/store";
import { readJsonObject, validateCandidateSession } from "@/lib/validation";

// Step two of candidate sign-in: trade the emailed 6-digit code for a session cookie.
// A code is single use, lasts 10 minutes and allows 5 tries; request /api/portal/otp for a fresh one.
// The sample candidate login exists only on the demo store.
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
    rateLimit(`portal-email:${email}`, 15, 60 * 60 * 1000);
    const result = await store.verifyCandidateOtp(email, hashOtp(email, parsed.value.code));
    if (result === "locked") {
      throw new HttpError(401, "Too many incorrect attempts. Request a new code.");
    }
    if (result !== "ok") throw new HttpError(401, "That code is incorrect or has expired");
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
