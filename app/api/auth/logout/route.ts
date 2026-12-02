import { ok, route } from "@/lib/api";
import { clearSessionCookie } from "@/lib/auth";

export const POST = route(async () => {
  const response = ok({ data: { signed_out: true } });
  clearSessionCookie(response);
  return response;
});
