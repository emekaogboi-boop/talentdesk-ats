import type { NextRequest } from "next/server";
import { ok, route, validationError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getStore } from "@/lib/store";
import type { StatusLookupResponse } from "@/lib/types";
import { readJsonObject, validateStatusLookup } from "@/lib/validation";

// Public: look up your own applications by email. The email goes in the body so it
// stays out of URLs and logs, and the response carries only role title, stage and dates.
// An unknown email gets the same shape as a known one (an empty list is not an error).
export const POST = route(async (request: NextRequest) => {
  rateLimit(`status-ip:${clientIp(request)}`, 20, 15 * 60 * 1000);

  const parsed = validateStatusLookup(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);
  rateLimit(`status-email:${parsed.value.email}`, 10, 60 * 60 * 1000);

  const body: StatusLookupResponse = { data: await getStore().lookupStatus(parsed.value.email) };
  return ok(body);
});
