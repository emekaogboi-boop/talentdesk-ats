import type { NextRequest } from "next/server";
import { HttpError, ok, route, validationError } from "@/lib/api";
import { requireManager } from "@/lib/auth";
import { getStore } from "@/lib/store";
import type { ScorecardResponse } from "@/lib/types";
import { isUuid, readJsonObject, validateScorecard } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

// Hiring managers only. Saves (or replaces) the caller's scorecard for a candidate on one of their roles.
// A candidate on someone else's role looks the same as one that doesn't exist.
export const PUT = route(async (request: NextRequest, { params }: Ctx) => {
  const manager = await requireManager(request);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Candidate not found");

  const parsed = validateScorecard(await readJsonObject(request));
  if (!parsed.ok) throw validationError(parsed.fields);

  const saved = await getStore().saveScorecard(id, manager, parsed.value);
  if (!saved) throw new HttpError(404, "Candidate not found");
  const body: ScorecardResponse = { data: saved };
  return ok(body);
});
