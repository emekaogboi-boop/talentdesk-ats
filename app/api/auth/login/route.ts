import type { NextRequest } from "next/server";
import { fail, HttpError, ok } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { getStore } from "@/lib/store";
import { readJsonObject, validateLogin } from "@/lib/validation";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const limitKey = `login:${clientIp(request)}`;
    rateLimit(limitKey, 10, 15 * 60 * 1000);

    const parsed = validateLogin(await readJsonObject(request));
    if (!parsed.ok) return fail(new HttpError(401, "Invalid email or password", parsed.fields));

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
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return fail(error);
    console.error("[talentdesk] login failed:", error);
    return fail(new HttpError(500, "Something went wrong"));
  }
}
