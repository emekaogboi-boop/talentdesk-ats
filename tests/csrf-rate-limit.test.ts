import { describe, expect, it, vi } from "vitest";
import { call, env, lib, request, routes, type CallInit } from "./harness";

const MINUTE = 60_000;
const SELF = "http://localhost:3000";

const MUTATING: { method: string; path: string; body?: unknown }[] = [
  { method: "POST", path: "/api/auth/login", body: { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!" } },
  { method: "POST", path: "/api/auth/demo", body: { role: "recruiter" } },
  { method: "POST", path: "/api/auth/logout", body: {} },
  { method: "POST", path: "/api/applications", body: {} },
  { method: "PATCH", path: "/api/applications/11111111-1111-4111-8111-111111111111", body: { status: "hired" } },
  { method: "POST", path: "/api/jobs", body: {} },
  { method: "PATCH", path: "/api/jobs/11111111-1111-4111-8111-111111111111", body: {} },
  { method: "DELETE", path: "/api/jobs/11111111-1111-4111-8111-111111111111" },
  { method: "PUT", path: "/api/manager/applications/11111111-1111-4111-8111-111111111111/scorecard", body: {} },
  { method: "POST", path: "/api/portal/otp", body: { email: "maya.chen@example.com" } },
  { method: "POST", path: "/api/portal/session", body: { demo: true } },
  { method: "DELETE", path: "/api/portal/session" },
  { method: "PATCH", path: "/api/portal/profile", body: {} },
];

function mutating(headers: Record<string, string>, route: (typeof MUTATING)[number]) {
  return request({ method: route.method, path: route.path, json: route.body, headers });
}

const isPassThrough = (response: Response) => response.headers.get("x-middleware-next") === "1";

describe("csrf helpers", () => {
  it("treats only unsafe methods as state changing", async () => {
    const { isStateChanging } = await lib.csrf();
    for (const method of ["POST", "PATCH", "PUT", "DELETE", "post", "delete"]) expect(isStateChanging(method)).toBe(true);
    for (const method of ["GET", "HEAD", "OPTIONS"]) expect(isStateChanging(method)).toBe(false);
  });

  it("accepts an Origin that matches the host", async () => {
    const { isSameOrigin } = await lib.csrf();
    expect(isSameOrigin(request({ method: "POST", headers: { origin: SELF } }))).toBe(true);
    expect(isSameOrigin(request({ method: "POST", headers: { origin: "http://LOCALHOST:3000" } }))).toBe(true);
  });

  it("falls back to the Referer when there is no Origin", async () => {
    const { isSameOrigin } = await lib.csrf();
    expect(isSameOrigin(request({ method: "POST", headers: { referer: `${SELF}/admin` } }))).toBe(true);
    expect(isSameOrigin(request({ method: "POST", headers: { referer: "https://evil.example/admin" } }))).toBe(false);
  });

  it("rejects requests with neither header, a null Origin or a foreign host", async () => {
    const { isSameOrigin } = await lib.csrf();
    const reject = (headers: Record<string, string>) => isSameOrigin(request({ method: "POST", headers }));
    expect(reject({})).toBe(false);
    expect(reject({ origin: "null" })).toBe(false);
    expect(reject({ origin: "https://evil.example" })).toBe(false);
    expect(reject({ origin: "http://localhost:3000.evil.example" })).toBe(false);
    expect(reject({ origin: "http://evil.example/http://localhost:3000" })).toBe(false);
    expect(reject({ origin: "http://localhost:4000" })).toBe(false);
    expect(reject({ origin: "not a url" })).toBe(false);
  });

  it("lets a bad Origin win over a good Referer", async () => {
    const { isSameOrigin } = await lib.csrf();
    const forged = request({ method: "POST", headers: { origin: "https://evil.example", referer: `${SELF}/admin` } });
    expect(isSameOrigin(forged)).toBe(false);
  });

  it("follows x-forwarded-host behind a proxy", async () => {
    const { isSameOrigin } = await lib.csrf();
    const headers = { origin: "https://jobs.example.com", "x-forwarded-host": "jobs.example.com, internal:3000" };
    expect(isSameOrigin(request({ method: "POST", headers }))).toBe(true);
  });

  it("trusts extra origins only when listed", async () => {
    const { isSameOrigin } = await lib.csrf();
    const fromWww = request({ method: "POST", headers: { origin: "https://www.example.com" } });
    expect(isSameOrigin(fromWww)).toBe(false);

    vi.stubEnv("TALENTDESK_ALLOWED_ORIGINS", "https://www.example.com, https://careers.example.com");
    expect(isSameOrigin(fromWww)).toBe(true);
    expect(isSameOrigin(request({ method: "POST", headers: { origin: "https://careers.example.com" } }))).toBe(true);
    expect(isSameOrigin(request({ method: "POST", headers: { origin: "https://other.example.com" } }))).toBe(false);
  });
});

describe("csrf proxy on mutating routes", () => {
  it.each(MUTATING)("$method $path", async (route) => {
    const { proxy, config } = await routes.proxy();
    expect(config.matcher).toBe("/api/:path*");

    const forged: Record<string, string>[] = [{}, { origin: "null" }, { origin: "https://evil.example" }, { referer: "https://evil.example/x" }];
    for (const headers of forged) {
      const response = await proxy(mutating(headers, route));
      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ error: "Cross-site request blocked" });
    }

    expect(isPassThrough(await proxy(mutating({ origin: SELF }, route)))).toBe(true);
    expect(isPassThrough(await proxy(mutating({ referer: `${SELF}/login` }, route)))).toBe(true);
  });

  it("does not gate read-only requests", async () => {
    const { proxy } = await routes.proxy();
    for (const method of ["GET", "HEAD"]) {
      const response = await proxy(request({ method, path: "/api/jobs" }));
      expect(isPassThrough(response)).toBe(true);
    }
  });

  it("stops a cross-site login before the handler can set a session", async () => {
    const { proxy } = await routes.proxy();
    const { POST } = await routes.login();
    const credentials = { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!" };

    const forged = request({ method: "POST", path: "/api/auth/login", json: credentials, headers: { origin: "https://evil.example" } });
    const blocked = await proxy(forged);
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get("set-cookie")).toBeNull();

    const genuine = request({ method: "POST", path: "/api/auth/login", json: credentials, headers: { origin: SELF } });
    expect(isPassThrough(await proxy(genuine))).toBe(true);
    const reply = await call(POST, { method: "POST", json: credentials });
    expect(reply.status).toBe(200);
  });
});

describe("rate limiter", () => {
  it("allows the limit and then answers 429 with Retry-After", async () => {
    const { rateLimit } = await lib.rateLimit();
    for (let i = 0; i < 3; i++) expect(() => rateLimit("k", 3, 60_000)).not.toThrow();

    let thrown: unknown;
    try {
      rateLimit("k", 3, 60_000);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ status: 429, message: "Too many requests, try again later" });
    expect((thrown as { headers: Record<string, string> }).headers["Retry-After"]).toBe("60");
  });

  it("counts keys independently", async () => {
    const { rateLimit } = await lib.rateLimit();
    rateLimit("a", 1, 60_000);
    expect(() => rateLimit("a", 1, 60_000)).toThrow();
    expect(() => rateLimit("b", 1, 60_000)).not.toThrow();
  });

  it("opens a new window once the old one has passed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rateLimit } = await lib.rateLimit();
    rateLimit("k", 1, 5 * MINUTE);
    expect(() => rateLimit("k", 1, 5 * MINUTE)).toThrow();

    vi.setSystemTime(Date.now() + 5 * MINUTE + 1);
    expect(() => rateLimit("k", 1, 5 * MINUTE)).not.toThrow();
  });

  it("reports the time left in the window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rateLimit } = await lib.rateLimit();
    rateLimit("k", 1, 10 * MINUTE);
    vi.setSystemTime(Date.now() + 4 * MINUTE);
    try {
      rateLimit("k", 1, 10 * MINUTE);
      throw new Error("expected a 429");
    } catch (error) {
      expect((error as { headers: Record<string, string> }).headers["Retry-After"]).toBe("360");
    }
  });

  it("can be cleared for a key", async () => {
    const { rateLimit, resetRateLimit } = await lib.rateLimit();
    rateLimit("k", 1, 60_000);
    resetRateLimit("k");
    expect(() => rateLimit("k", 1, 60_000)).not.toThrow();
  });

  it("drops expired buckets when the table grows large", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rateLimit } = await lib.rateLimit();
    for (let i = 0; i < 5001; i++) rateLimit(`old-${i}`, 5, MINUTE);
    vi.setSystemTime(Date.now() + 2 * MINUTE);
    rateLimit("fresh", 5, MINUTE);
    expect(globalThis.__talentdeskBuckets?.size).toBe(1);
  });

  it("takes the client address from the first x-forwarded-for entry", async () => {
    const { clientIp } = await lib.rateLimit();
    expect(clientIp(request({ headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } }))).toBe("203.0.113.5");
    expect(clientIp(request())).toBe("unknown");
  });
});

describe("rate limits on API routes", () => {
  const blankApplication: CallInit = { method: "POST", json: {} };

  it("limits application submissions to ten per hour per IP", async () => {
    const { POST } = await routes.applications();
    for (let i = 0; i < 10; i++) expect((await call(POST, { ...blankApplication, ip: "203.0.113.1" })).status).toBe(422);

    const blocked = await call(POST, { ...blankApplication, ip: "203.0.113.1" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("3600");
    expect((await call(POST, { ...blankApplication, ip: "203.0.113.2" })).status).toBe(422);
  });

  it("limits staff sign-in attempts to ten per fifteen minutes per IP", async () => {
    const { POST } = await routes.login();
    const wrong = { email: "recruiter@talentdesk.dev", password: "not-the-password" };
    for (let i = 0; i < 10; i++) expect((await call(POST, { method: "POST", json: wrong, ip: "203.0.113.3" })).status).toBe(401);

    const blocked = await call(POST, { method: "POST", json: wrong, ip: "203.0.113.3" });
    expect(blocked.status).toBe(429);
    expect(blocked.json).toEqual({ error: "Too many requests, try again later" });
    expect(blocked.headers.get("retry-after")).toBe("900");

    const correct = { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!" };
    expect((await call(POST, { method: "POST", json: correct, ip: "203.0.113.3" })).status).toBe(429);
  });

  it("forgives earlier failures after a successful staff sign-in", async () => {
    const { POST } = await routes.login();
    const wrong = { email: "recruiter@talentdesk.dev", password: "not-the-password" };
    const correct = { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!" };
    for (let i = 0; i < 9; i++) await call(POST, { method: "POST", json: wrong, ip: "203.0.113.4" });
    expect((await call(POST, { method: "POST", json: correct, ip: "203.0.113.4" })).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await call(POST, { method: "POST", json: wrong, ip: "203.0.113.4" })).status).toBe(401);
  });

  it("limits the one-click demo login to twenty per fifteen minutes per IP", async () => {
    const { POST } = await routes.demoLogin();
    for (let i = 0; i < 20; i++) expect((await call(POST, { method: "POST", json: { role: "recruiter" }, ip: "203.0.113.5" })).status).toBe(200);
    expect((await call(POST, { method: "POST", json: { role: "recruiter" }, ip: "203.0.113.5" })).status).toBe(429);
  });

  it("keeps limiting in production", async () => {
    env.productionDemo();
    const { POST } = await routes.login();
    const wrong = { email: "recruiter@talentdesk.dev", password: "nope" };
    for (let i = 0; i < 10; i++) await call(POST, { method: "POST", json: wrong, ip: "203.0.113.6" });
    expect((await call(POST, { method: "POST", json: wrong, ip: "203.0.113.6" })).status).toBe(429);
  });

  it("answers 413 for oversized bodies and 400 for malformed JSON", async () => {
    const { POST } = await routes.login();
    const huge = await call(POST, { method: "POST", rawBody: JSON.stringify({ email: "a@b.co", password: "x".repeat(70_000) }) });
    expect(huge.status).toBe(413);
    const malformed = await call(POST, { method: "POST", rawBody: "{nope", ip: "203.0.113.20" });
    expect(malformed.status).toBe(400);
    const notObject = await call(POST, { method: "POST", rawBody: "[1,2]", ip: "203.0.113.21" });
    expect(notObject.status).toBe(400);
  });
});
