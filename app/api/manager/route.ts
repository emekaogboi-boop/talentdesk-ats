import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api";
import { requireManager } from "@/lib/auth";
import { getStore } from "@/lib/store";
import type { ManagerWorkspaceResponse } from "@/lib/types";

// Hiring managers only: their assigned open roles and the candidates they may review.
// The shape carries no recruiter notes, audit log or other reviewers' scorecards.
export const GET = route(async (request: NextRequest) => {
  const manager = await requireManager(request);
  const body: ManagerWorkspaceResponse = { data: await getStore().getManagerWorkspace(manager) };
  return ok(body);
});
