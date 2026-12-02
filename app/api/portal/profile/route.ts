import type { NextRequest } from "next/server";
import { ok, route, validationError } from "@/lib/api";
import { requireCandidate } from "@/lib/candidate-session";
import { getStore } from "@/lib/store";
import type { CandidateProfileResponse } from "@/lib/types";
import { readJsonObject, validateCandidateProfile } from "@/lib/validation";

// Signed-in candidate: update contact details, skills summary and communication/privacy preferences.
// The email can't be changed here; it's the key their applications are matched on.
export const PATCH = route(async (request: NextRequest) => {
  const email = requireCandidate(request);

  const parsed = validateCandidateProfile(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);

  const store = getStore();
  const current = await store.getCandidateProfile(email);
  const phone = parsed.value.phone === undefined ? current.phone : parsed.value.phone;
  const smsUpdates = parsed.value.sms_updates ?? current.sms_updates;
  if (smsUpdates && !phone) throw validationError({ phone: "Add a phone number to receive text updates" });

  const body: CandidateProfileResponse = { data: await store.saveCandidateProfile(email, parsed.value) };
  return ok(body);
});
