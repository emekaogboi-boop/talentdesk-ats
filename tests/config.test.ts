import { describe, expect, it, vi } from "vitest";
import { blockNetwork, call, env, lib, OTHER_SECRET, routes, STRONG_SECRET } from "./harness";

async function configError(): Promise<Error> {
  const { assertRuntimeConfig } = await lib.config();
  try {
    assertRuntimeConfig();
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected assertRuntimeConfig to throw");
}

describe("production config fails closed", () => {
  it("does nothing outside production", async () => {
    const { assertRuntimeConfig } = await lib.config();
    expect(() => assertRuntimeConfig()).not.toThrow();
  });

  it("refuses to start without Supabase credentials or the demo opt-in", async () => {
    env.production();
    const error = await configError();
    expect(error.name).toBe("ConfigError");
    expect(error.message).toContain("NEXT_PUBLIC_SUPABASE_URL missing");
    expect(error.message).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY missing");
    expect(error.message).toContain("SUPABASE_SERVICE_ROLE_KEY missing");
    expect(error.message).toContain("will not fall back to demo data");
  });

  it("names only the Supabase variables that are missing", async () => {
    env.production();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefgh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    const error = await configError();
    expect(error.message).toContain("SUPABASE_SERVICE_ROLE_KEY missing");
    expect(error.message).not.toContain("NEXT_PUBLIC_SUPABASE_URL missing");
  });

  it("treats values copied from .env.example as missing", async () => {
    env.production();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefgh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "your-anon-key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "your-service-role-key");
    const { message } = await configError();
    expect(message).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY missing");
    expect(message).toContain("SUPABASE_SERVICE_ROLE_KEY missing");
    expect(message).not.toContain("NEXT_PUBLIC_SUPABASE_URL missing");
  });

  it("rejects a Supabase URL that is not http(s)", async () => {
    env.production();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "ftp://abcdefgh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    expect((await configError()).message).toContain("not a valid http(s) URL");
  });

  it("requires a strong candidate session secret when Supabase is configured", async () => {
    env.production();
    env.supabase();
    env.webhook();
    expect((await configError()).message).toContain("CANDIDATE_SESSION_SECRET must be a random value");

    vi.stubEnv("CANDIDATE_SESSION_SECRET", "too-short");
    expect((await configError()).message).toContain("CANDIDATE_SESSION_SECRET must be a random value");

    vi.stubEnv("CANDIDATE_SESSION_SECRET", "change-me-change-me-change-me-change-me");
    expect((await configError()).message).toContain("CANDIDATE_SESSION_SECRET must be a random value");

    vi.stubEnv("CANDIDATE_SESSION_SECRET", "a".repeat(40));
    expect((await configError()).message).toContain("CANDIDATE_SESSION_SECRET must be a random value");
  });

  it("requires a code delivery channel for candidate sign-in", async () => {
    env.production();
    env.supabase();
    env.secrets();
    expect((await configError()).message).toContain("need a delivery channel");
  });

  it("does not accept a plain-http OTP webhook in production", async () => {
    env.production();
    env.supabase();
    env.secrets();
    vi.stubEnv("OTP_WEBHOOK_URL", "http://mailer.example.com/send");
    const { message } = await configError();
    expect(message).toContain("OTP_WEBHOOK_URL must be a valid https:// URL");
  });

  it("does not accept a plain-http notification webhook in production", async () => {
    env.productionSupabase();
    vi.stubEnv("NOTIFY_WEBHOOK_URL", "http://hooks.example.com/ats");
    expect((await configError()).message).toContain("NOTIFY_WEBHOOK_URL must be a valid https:// URL");

    vi.stubEnv("NOTIFY_WEBHOOK_URL", "https://hooks.example.com/ats");
    vi.resetModules();
    const { assertRuntimeConfig } = await lib.config();
    expect(() => assertRuntimeConfig()).not.toThrow();
  });

  it("accepts a complete Supabase configuration with a webhook or SMTP", async () => {
    env.productionSupabase();
    const { assertRuntimeConfig } = await lib.config();
    expect(() => assertRuntimeConfig()).not.toThrow();

    vi.stubEnv("OTP_WEBHOOK_URL", "");
    vi.stubEnv("SMTP_FROM", "TalentDesk <no-reply@example.com>");
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.resetModules();
    const smtpConfig = await lib.config();
    expect(() => smtpConfig.assertRuntimeConfig()).not.toThrow();
  });

  it("requires both secrets for an intentional production demo", async () => {
    env.production();
    env.demoOptIn();
    const error = await configError();
    expect(error.message).toContain("AUTH_SECRET must be a random value");
    expect(error.message).toContain("CANDIDATE_SESSION_SECRET must be a random value");

    vi.stubEnv("AUTH_SECRET", STRONG_SECRET);
    expect((await configError()).message).not.toContain("AUTH_SECRET must be");
  });

  it("starts an intentional production demo once both secrets are strong", async () => {
    env.productionDemo();
    const { assertRuntimeConfig } = await lib.config();
    expect(() => assertRuntimeConfig()).not.toThrow();
  });

  it("only honours the opt-in when it is exactly true", async () => {
    env.production();
    env.secrets();
    vi.stubEnv("TALENTDESK_DEMO_MODE", "yes");
    expect((await configError()).message).toContain("Supabase is not configured");
  });
});

describe("secrets", () => {
  it("throws a ConfigError for missing or weak secrets in production", async () => {
    env.production();
    const { authSecret, candidateSessionSecret, ConfigError } = await lib.config();
    expect(() => authSecret()).toThrow(ConfigError);
    expect(() => candidateSessionSecret()).toThrow(/at least 32 characters in production/);

    vi.stubEnv("AUTH_SECRET", "your-secret-value-your-secret-value");
    expect(() => authSecret()).toThrow(ConfigError);
  });

  it("returns a configured secret untouched", async () => {
    env.production();
    vi.stubEnv("AUTH_SECRET", ` ${STRONG_SECRET} `);
    const { authSecret } = await lib.config();
    expect(authSecret()).toBe(STRONG_SECRET);
  });

  it("generates a stable random per-process secret outside production", async () => {
    const { authSecret, candidateSessionSecret } = await lib.config();
    const first = authSecret();
    expect(first).toHaveLength(64);
    expect(authSecret()).toBe(first);
    expect(candidateSessionSecret()).not.toBe(first);
  });

  it("classifies strong and weak values", async () => {
    const { isStrongSecret } = await lib.config();
    expect(isStrongSecret(STRONG_SECRET)).toBe(true);
    expect(isStrongSecret(undefined)).toBe(false);
    expect(isStrongSecret("")).toBe(false);
    expect(isStrongSecret("short")).toBe(false);
    expect(isStrongSecret("a".repeat(64))).toBe(false);
    expect(isStrongSecret("<generate-a-random-secret-of-32-chars>")).toBe(false);
  });
});

describe("store selection", () => {
  it("refuses to serve demo data in production without the opt-in", async () => {
    env.production();
    env.secrets();
    const { getStore } = await lib.store();
    expect(() => getStore()).toThrow(/Invalid production configuration/);
  });

  it("serves the demo store locally when Supabase is not configured", async () => {
    const { getStore } = await lib.store();
    expect(getStore().mode).toBe("demo");
  });

  it("serves the demo store in production only on purpose", async () => {
    env.productionDemo();
    const { getStore } = await lib.store();
    expect(getStore().mode).toBe("demo");
  });

  it("uses Supabase when it is fully configured, even with the demo opt-in set", async () => {
    env.productionSupabase();
    env.demoOptIn();
    const { getStore } = await lib.store();
    expect(getStore().mode).toBe("supabase");
    const { isDemoModeActive } = await lib.config();
    expect(isDemoModeActive()).toBe(false);
  });

  it("reports whether demo mode is active", async () => {
    const config = await lib.config();
    expect(config.isDemoModeActive()).toBe(true);
    expect(config.canPreviewOtp()).toBe(true);

    env.production();
    expect(config.isDemoModeActive()).toBe(false);
    expect(config.canPreviewOtp()).toBe(false);

    env.demoOptIn();
    expect(config.isDemoModeActive()).toBe(true);
    expect(config.canPreviewOtp()).toBe(false);
  });
});

describe("demo lockout", () => {
  const demoLogin = { email: "recruiter@talentdesk.dev", password: "DemoRecruiter123!" };

  it("rejects demo credentials on the staff login route when Supabase is the store", async () => {
    env.productionSupabase();
    const fetchMock = blockNetwork();
    const { POST } = await routes.login();

    for (const credentials of [
      demoLogin,
      { email: "admin@talentdesk.dev", password: "DemoAdmin123!" },
      { email: "manager@talentdesk.dev", password: "DemoManager123!" },
      { email: "MANAGER@talentdesk.dev", password: "DemoManager123!" },
    ]) {
      const reply = await call(POST, { method: "POST", json: credentials });
      expect(reply.status).toBe(401);
      expect(reply.json).toEqual({ error: "Invalid email or password" });
      expect(reply.cookie("td_session")).toBeUndefined();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects the one-click demo logins when demo mode is off", async () => {
    env.productionSupabase();
    const fetchMock = blockNetwork();
    const { POST } = await routes.demoLogin();

    for (const role of ["recruiter", "hiring_manager"]) {
      const reply = await call(POST, { method: "POST", json: { role } });
      expect(reply.status).toBe(404);
      expect(reply.cookie("td_session")).toBeUndefined();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects the one-click candidate demo login when demo mode is off", async () => {
    env.productionSupabase();
    blockNetwork();
    const { POST } = await routes.portalSession();
    const reply = await call(POST, { method: "POST", json: { demo: true } });
    expect(reply.status).toBe(404);
    expect(reply.cookie("td_candidate")).toBeUndefined();
  });

  it("serves no session at all when production has neither Supabase nor the demo opt-in", async () => {
    env.production();
    env.secrets();
    const login = await routes.login();
    const demo = await routes.demoLogin();
    const portal = await routes.portalSession();

    const attempts = [
      await call(login.POST, { method: "POST", json: demoLogin }),
      await call(demo.POST, { method: "POST", json: { role: "recruiter" } }),
      await call(portal.POST, { method: "POST", json: { demo: true } }),
    ];
    for (const reply of attempts) {
      expect(reply.status).toBe(500);
      expect(reply.json).toEqual({ error: "Something went wrong" });
      expect(reply.cookie("td_session")).toBeUndefined();
      expect(reply.cookie("td_candidate")).toBeUndefined();
    }
  });

  it("flags built-in demo credentials regardless of case in the email", async () => {
    const { isDemoCredential } = await lib.store();
    expect(isDemoCredential("Recruiter@TalentDesk.dev", "DemoRecruiter123!")).toBe(true);
    expect(isDemoCredential("recruiter@talentdesk.dev", "wrong")).toBe(false);
    expect(isDemoCredential("someone@example.com", "DemoRecruiter123!")).toBe(false);
  });

  it("allows the demo logins when the demo store is active", async () => {
    const { POST } = await routes.demoLogin();
    const recruiter = await call(POST, { method: "POST", json: { role: "recruiter" } });
    expect(recruiter.status).toBe(200);
    expect(recruiter.json.data).toMatchObject({ email: "recruiter@talentdesk.dev", role: "recruiter" });
    expect(recruiter.cookie("td_session")?.raw).toMatch(/HttpOnly/i);

    const manager = await call(POST, { method: "POST", json: { role: "hiring_manager" } });
    expect(manager.json.data).toMatchObject({ role: "hiring_manager" });
  });

  it("allows the demo logins in production when the demo opt-in is on", async () => {
    env.productionDemo();
    const { POST } = await routes.demoLogin();
    const reply = await call(POST, { method: "POST", json: { role: "recruiter" } });
    expect(reply.status).toBe(200);
    const cookie = reply.cookie("td_session");
    expect(cookie?.raw).toMatch(/Secure/i);
    expect(cookie?.raw).toMatch(/SameSite=lax/i);
  });

  it("rejects unknown demo roles", async () => {
    const { POST } = await routes.demoLogin();
    const reply = await call(POST, { method: "POST", json: { role: "owner" } });
    expect(reply.status).toBe(422);
    expect(reply.json.fields.role).toBeDefined();
  });

  it("stops verifying candidate tokens when the signing secret changes", async () => {
    env.productionDemo();
    vi.stubEnv("CANDIDATE_SESSION_SECRET", OTHER_SECRET);
    const { createCandidateToken, readCandidateToken } = await lib.candidateSession();
    const token = createCandidateToken("maya.chen@example.com");
    expect(readCandidateToken(token)).toBe("maya.chen@example.com");

    vi.stubEnv("CANDIDATE_SESSION_SECRET", STRONG_SECRET);
    expect(readCandidateToken(token)).toBeNull();
  });
});
