import { describe, expect, it, vi } from "vitest";
import {
  call,
  candidateCookie,
  captureOtpDelivery,
  env,
  findApplication,
  lib,
  OTHER_SECRET,
  routes,
  staffCookie,
} from "./harness";

const MAYA = "maya.chen@example.com";
const DANIEL = "daniel.okafor@example.com";
const MINUTE = 60_000;

async function requestCode(email: string, ip = "10.0.0.1") {
  const { POST } = await routes.portalOtp();
  return call(POST, { method: "POST", json: { email }, ip });
}

async function submitCode(email: string, code: string, ip = "10.0.0.1") {
  const { POST } = await routes.portalSession();
  return call(POST, { method: "POST", json: { email, code }, ip });
}

function wrongCode(code: string): string {
  return code === "000000" ? "000001" : "000000";
}

describe("OTP generation and hashing", () => {
  it("produces zero-padded six digit codes that vary", async () => {
    const { generateOtp } = await lib.candidateOtp();
    const codes = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = generateOtp();
      expect(code).toMatch(/^\d{6}$/);
      codes.add(code);
    }
    expect(codes.size).toBeGreaterThan(150);
  });

  it("expires codes after ten minutes", async () => {
    const { OTP_TTL_MINUTES, OTP_TTL_MS } = await lib.candidateOtp();
    expect(OTP_TTL_MINUTES).toBe(10);
    expect(OTP_TTL_MS).toBe(10 * MINUTE);
  });

  it("hashes with HMAC bound to the email and the server secret", async () => {
    vi.stubEnv("CANDIDATE_SESSION_SECRET", OTHER_SECRET);
    const { hashOtp } = await lib.candidateOtp();
    const hash = hashOtp(MAYA, "123456");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("123456");
    expect(hashOtp(MAYA, "123456")).toBe(hash);
    expect(hashOtp(MAYA, "123457")).not.toBe(hash);
    expect(hashOtp(DANIEL, "123456")).not.toBe(hash);

    vi.resetModules();
    vi.stubEnv("CANDIDATE_SESSION_SECRET", "Hq3Wd8Ls1Vx6Kb4Nz9Tm2Rc7Yf5Jp0Ga");
    const other = await lib.candidateOtp();
    expect(other.hashOtp(MAYA, "123456")).not.toBe(hash);
  });
});

describe("requesting a sign-in code", () => {
  it("emails a six digit code to an address that has applied", async () => {
    const delivery = captureOtpDelivery();
    vi.stubEnv("OTP_WEBHOOK_SECRET", "webhook-shared-secret");
    const reply = await requestCode(MAYA);

    expect(reply.status).toBe(200);
    expect(reply.json).toEqual({ data: { sent: true } });
    expect(delivery.sent).toHaveLength(1);
    expect(delivery.last().to).toBe(MAYA);
    expect(delivery.last().code).toMatch(/^\d{6}$/);

    const [, init] = delivery.fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const payload = JSON.parse(String(init.body));
    expect(payload.expires_in_minutes).toBe(10);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer webhook-shared-secret");
  });

  it("answers identically for an unknown address and sends nothing", async () => {
    const delivery = captureOtpDelivery();
    const known = await requestCode(MAYA);
    const unknown = await requestCode("nobody@example.com");

    expect(unknown.status).toBe(known.status);
    expect(unknown.json).toEqual(known.json);
    expect(delivery.sent.map((m) => m.to)).toEqual([MAYA]);
  });

  it("still answers generically when delivery fails", async () => {
    captureOtpDelivery();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 502 })));
    const reply = await requestCode(MAYA);
    expect(reply.status).toBe(200);
    expect(reply.json).toEqual({ data: { sent: true } });
  });

  it("rejects a malformed email", async () => {
    captureOtpDelivery();
    const reply = await requestCode("not-an-email");
    expect(reply.status).toBe(422);
    expect(reply.json.fields.email).toBeDefined();
  });

  it("reports 503 when production has no delivery channel", async () => {
    env.productionDemo();
    const reply = await requestCode(MAYA);
    expect(reply.status).toBe(503);
  });

  it("prints the code locally only on the demo store outside production", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const reply = await requestCode(MAYA);
    expect(reply.status).toBe(200);
    expect(info.mock.calls.some(([line]) => String(line).includes("LOCAL DEMO ONLY"))).toBe(true);
  });
});

describe("verifying a sign-in code", () => {
  it("signs the candidate in and sets a hardened cookie", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const reply = await submitCode(MAYA, delivery.last().code);

    expect(reply.status).toBe(200);
    expect(reply.json).toEqual({ data: { email: MAYA } });
    const cookie = reply.cookie("td_candidate");
    expect(cookie?.raw).toMatch(/HttpOnly/i);
    expect(cookie?.raw).toMatch(/SameSite=lax/i);
    expect(cookie?.raw).toMatch(/Max-Age=28800/i);

    const { GET } = await routes.portal();
    const portal = await call(GET, { cookie: `td_candidate=${cookie?.value}` });
    expect(portal.status).toBe(200);
    expect(portal.json.data.applications.length).toBeGreaterThan(0);
  });

  it("accepts a code typed with a space in the middle", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const { code } = delivery.last();
    const reply = await submitCode(MAYA, `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(reply.status).toBe(200);
  });

  it("works once", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const { code } = delivery.last();
    expect((await submitCode(MAYA, code)).status).toBe(200);

    const again = await submitCode(MAYA, code);
    expect(again.status).toBe(401);
    expect(again.cookie("td_candidate")).toBeUndefined();
  });

  it("rejects a wrong code without setting a cookie", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const reply = await submitCode(MAYA, wrongCode(delivery.last().code));
    expect(reply.status).toBe(401);
    expect(reply.json.error).toBe("That code is incorrect or has expired");
    expect(reply.cookie("td_candidate")).toBeUndefined();
  });

  it("rejects codes that are not six digits", async () => {
    captureOtpDelivery();
    await requestCode(MAYA);
    for (const code of ["12345", "1234567", "abcdef", ""]) {
      const reply = await submitCode(MAYA, code);
      expect(reply.status).toBe(422);
    }
  });

  it("rejects a code nobody asked for", async () => {
    const reply = await submitCode(MAYA, "123456");
    expect(reply.status).toBe(401);
  });

  it("is still valid just before ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    vi.setSystemTime(Date.now() + 10 * MINUTE - 1000);
    expect((await submitCode(MAYA, delivery.last().code)).status).toBe(200);
  });

  it("expires after ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    vi.setSystemTime(Date.now() + 10 * MINUTE);
    const reply = await submitCode(MAYA, delivery.last().code);
    expect(reply.status).toBe(401);
    expect(reply.json.error).toBe("That code is incorrect or has expired");
    expect(reply.cookie("td_candidate")).toBeUndefined();
  });

  it("locks the code after five wrong attempts, even for the right code", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const { code } = delivery.last();

    for (let attempt = 1; attempt <= 4; attempt++) {
      const reply = await submitCode(MAYA, wrongCode(code));
      expect(reply.json.error).toBe("That code is incorrect or has expired");
    }
    const fifth = await submitCode(MAYA, wrongCode(code));
    expect(fifth.status).toBe(401);
    expect(fifth.json.error).toBe("Too many incorrect attempts. Request a new code.");

    const rightCode = await submitCode(MAYA, code);
    expect(rightCode.status).toBe(401);
    expect(rightCode.cookie("td_candidate")).toBeUndefined();
  });

  it("lets a fresh code through after a lockout", async () => {
    const delivery = captureOtpDelivery();
    await requestCode(MAYA);
    const first = delivery.last().code;
    for (let attempt = 0; attempt < 5; attempt++) await submitCode(MAYA, wrongCode(first));

    await requestCode(MAYA);
    const reply = await submitCode(MAYA, delivery.last().code);
    expect(reply.status).toBe(200);
  });

  it("invalidates the earlier code when a new one is issued", async () => {
    const { hashOtp } = await lib.candidateOtp();
    const { getStore } = await lib.store();
    const store = getStore();
    const expiresAt = new Date(Date.now() + 10 * MINUTE);
    await store.issueCandidateOtp(MAYA, hashOtp(MAYA, "111111"), expiresAt);
    await store.issueCandidateOtp(MAYA, hashOtp(MAYA, "222222"), expiresAt);

    expect(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "111111"))).toBe("invalid");
    expect(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "222222"))).toBe("ok");
  });

  it("binds a code to the email it was issued for", async () => {
    const { hashOtp } = await lib.candidateOtp();
    const { getStore } = await lib.store();
    const store = getStore();
    await store.issueCandidateOtp(MAYA, hashOtp(MAYA, "246810"), new Date(Date.now() + 10 * MINUTE));

    expect(await store.verifyCandidateOtp(DANIEL, hashOtp(DANIEL, "246810"))).toBe("invalid");
    expect(await store.verifyCandidateOtp(MAYA, hashOtp(DANIEL, "246810"))).toBe("invalid");
    expect(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "246810"))).toBe("ok");
    expect(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "246810"))).toBe("invalid");
  });

  it("reports the lock at the store level", async () => {
    const { hashOtp } = await lib.candidateOtp();
    const { getStore, OTP_MAX_ATTEMPTS } = await lib.store();
    const store = getStore();
    await store.issueCandidateOtp(MAYA, hashOtp(MAYA, "246810"), new Date(Date.now() + 10 * MINUTE));

    const results = [];
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) results.push(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "000000")));
    expect(results).toEqual(["invalid", "invalid", "invalid", "invalid", "locked"]);
    expect(await store.verifyCandidateOtp(MAYA, hashOtp(MAYA, "246810"))).toBe("locked");
  });
});

describe("sign-in rate limiting", () => {
  it("allows three code requests per email every ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    captureOtpDelivery();
    for (let i = 0; i < 3; i++) expect((await requestCode(MAYA)).status).toBe(200);

    const blocked = await requestCode(MAYA);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);

    vi.setSystemTime(Date.now() + 10 * MINUTE + 1000);
    expect((await requestCode(MAYA)).status).toBe(200);
  });

  it("allows ten code requests per IP every fifteen minutes", async () => {
    captureOtpDelivery();
    for (let i = 0; i < 10; i++) expect((await requestCode(`person${i}@example.com`, "203.0.113.9")).status).toBe(200);

    expect((await requestCode("person10@example.com", "203.0.113.9")).status).toBe(429);
    expect((await requestCode("person10@example.com", "203.0.113.10")).status).toBe(200);
  });

  it("limits code guesses per IP and per email", async () => {
    captureOtpDelivery();
    for (let i = 0; i < 15; i++) {
      expect((await submitCode(MAYA, "123456", `198.51.100.${i}`)).status).toBe(401);
    }
    const byEmail = await submitCode(MAYA, "123456", "198.51.100.200");
    expect(byEmail.status).toBe(429);

    for (let i = 0; i < 20; i++) await submitCode(`user${i}@example.com`, "123456", "192.0.2.7");
    expect((await submitCode("another@example.com", "123456", "192.0.2.7")).status).toBe(429);
  });
});

describe("candidate session isolation", () => {
  it("shows each candidate only their own applications", async () => {
    const { GET: portal } = await routes.portal();
    const { GET: status } = await routes.status();

    const maya = await call(portal, { cookie: await candidateCookie(MAYA) });
    const daniel = await call(portal, { cookie: await candidateCookie(DANIEL) });

    expect(maya.json.data.applications).toHaveLength(3);
    expect(daniel.json.data.applications).toHaveLength(1);
    expect(maya.json.data.profile.email).toBe(MAYA);
    expect(daniel.json.data.profile.email).toBe(DANIEL);

    const ids = new Set(maya.json.data.applications.map((a: { id: string }) => a.id));
    expect(ids.has(daniel.json.data.applications[0].id)).toBe(false);

    const mayaStatus = await call(status, { cookie: await candidateCookie(MAYA) });
    const danielStatus = await call(status, { cookie: await candidateCookie(DANIEL) });
    expect(mayaStatus.json.data).toHaveLength(3);
    expect(danielStatus.json.data).toHaveLength(1);
    expect(danielStatus.json.data[0].job_title).toBe("Senior Frontend Engineer");
  });

  it("never exposes internal notes or raw stages to the candidate", async () => {
    const { GET } = await routes.portal();
    const reply = await call(GET, { cookie: await candidateCookie(MAYA) });
    expect(reply.text).not.toContain("admin_notes");
    expect(reply.text).not.toContain("Do not share");
    expect(reply.text).not.toContain("recruiter_review");
    expect(reply.text).not.toContain("interview_scheduled");
  });

  it("lets a candidate withdraw their own application only", async () => {
    const recruiter = await staffCookie("recruiter");
    const danielApp = await findApplication(recruiter, DANIEL);
    const { PATCH } = await routes.application();

    const crossAccount = await call(PATCH, {
      method: "PATCH",
      id: danielApp.id,
      json: { status: "withdrawn" },
      cookie: await candidateCookie(MAYA),
    });
    expect(crossAccount.status).toBe(404);
    expect((await findApplication(recruiter, DANIEL)).status).toBe("new");

    const own = await call(PATCH, {
      method: "PATCH",
      id: danielApp.id,
      json: { status: "withdrawn" },
      cookie: await candidateCookie(DANIEL),
    });
    expect(own.status).toBe(200);
    expect(own.json.data.status).toBe("withdrawn");
    expect((await findApplication(recruiter, DANIEL)).status).toBe("withdrawn");
  });

  it("limits candidates to withdrawing, nothing else", async () => {
    const recruiter = await staffCookie("recruiter");
    const mayaApp = await findApplication(recruiter, MAYA, "Product Designer");
    const { PATCH } = await routes.application();
    const cookie = await candidateCookie(MAYA);

    for (const json of [{ status: "hired" }, { status: "withdrawn", admin_notes: "x" }, { admin_notes: "x" }, {}]) {
      const reply = await call(PATCH, { method: "PATCH", id: mayaApp.id, json, cookie });
      expect(reply.status).toBe(422);
    }
    expect((await findApplication(recruiter, MAYA, "Product Designer")).status).toBe("recruiter_review");
  });

  it("refuses to withdraw an application that is already closed out", async () => {
    const recruiter = await staffCookie("recruiter");
    const rejected = await findApplication(recruiter, MAYA, "Operations Coordinator");
    const { PATCH } = await routes.application();
    const reply = await call(PATCH, {
      method: "PATCH",
      id: rejected.id,
      json: { status: "withdrawn" },
      cookie: await candidateCookie(MAYA),
    });
    expect(reply.status).toBe(409);
  });

  it("keeps profile edits on the signed-in candidate", async () => {
    const { PATCH } = await routes.portalProfile();
    const reply = await call(PATCH, {
      method: "PATCH",
      json: { location: "Lisbon, Portugal", email: DANIEL },
      cookie: await candidateCookie(MAYA),
    });
    expect(reply.status).toBe(200);
    expect(reply.json.data.email).toBe(MAYA);
    expect(reply.json.data.location).toBe("Lisbon, Portugal");

    const { getStore } = await lib.store();
    const daniel = await getStore().getCandidateProfile(DANIEL);
    expect(daniel.location).not.toBe("Lisbon, Portugal");
  });

  it("rejects requests without a candidate session", async () => {
    const { GET: portal } = await routes.portal();
    const { GET: status } = await routes.status();
    const { PATCH: profile } = await routes.portalProfile();

    expect((await call(portal)).status).toBe(401);
    expect((await call(status)).status).toBe(401);
    expect((await call(profile, { method: "PATCH", json: { location: "x" } })).status).toBe(401);
  });

  it("rejects a token whose payload was swapped to another candidate", async () => {
    const { createCandidateToken, readCandidateToken } = await lib.candidateSession();
    const [, mayaSig] = createCandidateToken(MAYA).split(".");
    const [danielPayload] = createCandidateToken(DANIEL).split(".");
    expect(readCandidateToken(`${danielPayload}.${mayaSig}`)).toBeNull();
  });

  it("rejects malformed and extra-segment tokens", async () => {
    const { createCandidateToken, readCandidateToken } = await lib.candidateSession();
    const token = createCandidateToken(MAYA);
    expect(readCandidateToken("")).toBeNull();
    expect(readCandidateToken("abc")).toBeNull();
    expect(readCandidateToken(`${token}.extra`)).toBeNull();
    expect(readCandidateToken(`${token.split(".")[0]}.`)).toBeNull();
  });

  it("expires sessions after eight hours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { GET } = await routes.portal();
    const cookie = await candidateCookie(MAYA);

    vi.setSystemTime(Date.now() + 8 * 60 * MINUTE - 1000);
    expect((await call(GET, { cookie })).status).toBe(200);
    vi.setSystemTime(Date.now() + 2000);
    expect((await call(GET, { cookie })).status).toBe(401);
  });

  it("does not accept a staff token as a candidate session", async () => {
    const staff = await staffCookie("recruiter");
    const token = staff.split("=")[1];
    const { GET } = await routes.portal();
    expect((await call(GET, { cookie: `td_candidate=${token}` })).status).toBe(401);
  });

  it("does not let a candidate session act as staff", async () => {
    const cookie = await candidateCookie(MAYA);
    const { GET } = await routes.applications();
    expect((await call(GET, { cookie })).status).toBe(401);
  });

  it("clears the cookie on sign out", async () => {
    const { DELETE } = await routes.portalSession();
    const reply = await call(DELETE, { method: "DELETE", cookie: await candidateCookie(MAYA) });
    expect(reply.status).toBe(200);
    expect(reply.cookie("td_candidate")?.raw).toMatch(/Max-Age=0/i);
  });

  it("signs the demo candidate in only on the demo store", async () => {
    const { POST } = await routes.portalSession();
    const reply = await call(POST, { method: "POST", json: { demo: true } });
    expect(reply.status).toBe(200);
    expect(reply.json.data.email).toBe(MAYA);
    expect(reply.cookie("td_candidate")).toBeDefined();
  });
});
