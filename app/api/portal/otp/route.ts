import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { deliverOtp, generateOtp, hashOtp, isOtpDeliveryAvailable, OTP_TTL_MS } from "@/lib/candidate-otp";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getStore } from "@/lib/store";
import { readJsonObject, validateCandidateOtpRequest } from "@/lib/validation";

// Step one of candidate sign-in: email a 6-digit code to an address that has applied.
// The answer is identical whether or not the email is known, so this can't be used to find out
// who has applied. Per-IP and per-email limits slow down code flooding.
export const POST = route(async (request: NextRequest) => {
  rateLimit(`otp-ip:${clientIp(request)}`, 10, 15 * 60 * 1000);

  const parsed = validateCandidateOtpRequest(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);
  const { email } = parsed.value;
  rateLimit(`otp-email:${email}`, 3, 10 * 60 * 1000);

  if (!isOtpDeliveryAvailable()) throw new HttpError(503, "Email sign-in isn't available right now");

  const store = getStore();
  if ((await store.listCandidateApplications(email)).length > 0) {
    const code = generateOtp();
    try {
      await store.issueCandidateOtp(email, hashOtp(email, code), new Date(Date.now() + OTP_TTL_MS));
      await deliverOtp(email, code);
    } catch (error) {
      // Logged, but the caller still gets the generic answer.
      console.error("[talentdesk] could not send sign-in code:", error);
    }
  }

  return ok({ data: { sent: true } });
});
