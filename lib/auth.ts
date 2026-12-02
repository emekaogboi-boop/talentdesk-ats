import type { NextRequest, NextResponse } from "next/server";
import { HttpError } from "./api";
import { getStore } from "./store";
import type { StaffRole, StaffUser } from "./types";

export const SESSION_COOKIE = "td_session";

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export function setSessionCookie(response: NextResponse, token: string, maxAgeSeconds: number) {
  response.cookies.set(SESSION_COOKIE, token, { ...cookieBase, maxAge: maxAgeSeconds });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { ...cookieBase, maxAge: 0 });
}

export async function getStaff(request: NextRequest): Promise<StaffUser | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return getStore().verifySession(token);
}

export async function requireStaff(request: NextRequest, role: StaffRole): Promise<StaffUser> {
  const user = await getStaff(request);
  if (!user) throw new HttpError(401, "Authentication required");
  if (user.role !== role) throw new HttpError(403, "You don't have access to this");
  return user;
}

// Recruiters run the whole pipeline.
export const requireRecruiter = (request: NextRequest) => requireStaff(request, "recruiter");
export const requireManager = (request: NextRequest) => requireStaff(request, "hiring_manager");

export async function getRecruiter(request: NextRequest): Promise<StaffUser | null> {
  const user = await getStaff(request);
  return user?.role === "recruiter" ? user : null;
}

