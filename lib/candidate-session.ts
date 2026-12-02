import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { HttpError } from "./api";

export const CANDIDATE_COOKIE = "td_candidate";
const SESSION_SECONDS = 60 * 60 * 8;

declare global {
  var __talentdeskCandidateSecret: Buffer | undefined;
}

// Set CANDIDATE_SESSION_SECRET in production so sessions survive restarts and work across instances.
function secret(): string | Buffer {
  const configured = process.env.CANDIDATE_SESSION_SECRET?.trim();
  if (configured) return configured;
  return (globalThis.__talentdeskCandidateSecret ??= randomBytes(32));
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createCandidateToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: email.toLowerCase(), exp: Date.now() + SESSION_SECONDS * 1000 }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readCandidateToken(token: string): string | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof sub !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    return sub;
  } catch {
    return null;
  }
}

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export function setCandidateCookie(response: NextResponse, email: string) {
  response.cookies.set(CANDIDATE_COOKIE, createCandidateToken(email), { ...cookieBase, maxAge: SESSION_SECONDS });
}

export function clearCandidateCookie(response: NextResponse) {
  response.cookies.set(CANDIDATE_COOKIE, "", { ...cookieBase, maxAge: 0 });
}

export function getCandidateEmail(request: NextRequest): string | null {
  const token = request.cookies.get(CANDIDATE_COOKIE)?.value;
  return token ? readCandidateToken(token) : null;
}

export function requireCandidate(request: NextRequest): string {
  const email = getCandidateEmail(request);
  if (!email) throw new HttpError(401, "Please sign in to the candidate portal");
  return email;
}
