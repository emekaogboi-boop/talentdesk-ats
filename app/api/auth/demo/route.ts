import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { demoCredentials, getStore } from "@/lib/store";
import { readJsonObject } from "@/lib/validation";

// One-click demo staff login. It only exists on the demo store (never against Supabase), and the
// credentials live here on the server instead of in the login page's JavaScript.
export const POST = route(async (request: NextRequest) => {
  rateLimit(`demo-login:${clientIp(request)}`, 20, 15 * 60 * 1000);

  const store = getStore();
  if (store.mode !== "demo") throw new HttpError(404, "Demo login isn't available");

  const { role } = await readJsonObject(request);
  if (role !== "recruiter" && role !== "hiring_manager") throw validationError({ role: "Unknown demo role" });

  const { email, password } = demoCredentials(role);
  const session = await store.signIn(email, password);
  if (!session) throw new HttpError(404, "Demo login isn't available");

  const response = ok({ data: { email: session.user.email, name: session.user.name, role: session.user.role } });
  setSessionCookie(response, session.token, session.expiresIn);
  return response;
});
