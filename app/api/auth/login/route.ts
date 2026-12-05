import type { NextRequest } from "next/server";
import { fail, HttpError, ok, route } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { getStore, isDemoCredential } from "@/lib/store";
import { readJsonObject, validateLogin } from "@/lib/validation";

export const POST = route(async (request: NextRequest) => {
  const limitKey = `login:${clientIp(request)}`;
  rateLimit(limitKey, 10, 15 * 60 * 1000);

  const parsed = validateLogin(await readJsonObject(request));
  if (!parsed.ok) return fail(new HttpError(401, "Invalid email or password", parsed.fields));

  // The built-in demo passwords are public, so they're refused anywhere but the demo store.
  if (getStore().mode !== "demo" && isDemoCredential(parsed.value.email, parsed.value.password)) {
    return fail(new HttpError(401, "Invalid email or password"));
  }
  let timeout: ReturnType<typeof setTimeout>;
  const session = await Promise.race([
    getStore().signIn(parsed.value.email, parsed.value.password),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Login timed out")), 5_000);
    }),
  ]).finally(() => clearTimeout(timeout));
  // Same message whether the email is unknown, the password is wrong, or the
  // account has no staff role.
  if (!session) return fail(new HttpError(401, "Invalid email or password"));

  resetRateLimit(limitKey);
  const response = ok({ data: { email: session.user.email, name: session.user.name, role: session.user.role } });
  setSessionCookie(response, session.token, session.expiresIn);
  return response;
});
