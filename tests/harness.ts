import { NextRequest } from "next/server";
import { vi } from "vitest";

export const ORIGIN = "http://localhost:3000";

// Modules are reloaded for every test (see resetRuntime), so they are always imported lazily.
export const lib = {
  auth: () => import("@/lib/auth"),
  candidateOtp: () => import("@/lib/candidate-otp"),
  candidateSession: () => import("@/lib/candidate-session"),
  config: () => import("@/lib/config"),
  csrf: () => import("@/lib/csrf"),
  rateLimit: () => import("@/lib/rate-limit"),
  store: () => import("@/lib/store"),
};

export const routes = {
  applications: () => import("@/app/api/applications/route"),
  applicationQueues: () => import("@/app/api/applications/queues/route"),
  application: () => import("@/app/api/applications/[id]/route"),
  applicationCompare: () => import("@/app/api/applications/compare/route"),
  applicationExport: () => import("@/app/api/applications/export/route"),
  analytics: () => import("@/app/api/analytics/route"),
  resume: () => import("@/app/api/applications/[id]/resume/route"),
  demoLogin: () => import("@/app/api/auth/demo/route"),
  login: () => import("@/app/api/auth/login/route"),
  logout: () => import("@/app/api/auth/logout/route"),
  jobs: () => import("@/app/api/jobs/route"),
  job: () => import("@/app/api/jobs/[id]/route"),
  manager: () => import("@/app/api/manager/route"),
  scorecard: () => import("@/app/api/manager/applications/[id]/scorecard/route"),
  portal: () => import("@/app/api/portal/route"),
  portalOtp: () => import("@/app/api/portal/otp/route"),
  portalProfile: () => import("@/app/api/portal/profile/route"),
  portalSession: () => import("@/app/api/portal/session/route"),
  status: () => import("@/app/api/status/route"),
  proxy: () => import("@/proxy"),
};

const ENV_NAMES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TALENTDESK_DEMO_MODE",
  "TALENTDESK_ALLOWED_ORIGINS",
  "AUTH_SECRET",
  "CANDIDATE_SESSION_SECRET",
  "OTP_WEBHOOK_URL",
  "OTP_WEBHOOK_SECRET",
  "SMTP_FROM",
  "SMTP_URL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "NOTIFY_WEBHOOK_URL",
  "NOTIFY_WEBHOOK_SECRET",
  "NOTIFY_EMAIL",
];

export const STRONG_SECRET = "q7Lm2Xv9Rk4Tz8Wc1Nb6Hy3Pd5Fs0JgA";
export const OTHER_SECRET = "Zr5Ek8Vt2Mn7Qa4Xb9Lc1Yh6Wd3Pu0Sf";

// Every test starts from an empty environment, a fresh module graph and empty in-process state.
export function resetRuntime() {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  delete globalThis.__talentdeskDemo;
  delete globalThis.__talentdeskBuckets;
  delete globalThis.__talentdeskDevSecrets;
  for (const name of ENV_NAMES) vi.stubEnv(name, "");
  vi.stubEnv("NODE_ENV", "test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}

export const env = {
  production: () => vi.stubEnv("NODE_ENV", "production"),
  supabase() {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefgh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-tests");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-for-tests");
  },
  secrets() {
    vi.stubEnv("AUTH_SECRET", STRONG_SECRET);
    vi.stubEnv("CANDIDATE_SESSION_SECRET", STRONG_SECRET);
  },
  demoOptIn: () => vi.stubEnv("TALENTDESK_DEMO_MODE", "true"),
  webhook: () => vi.stubEnv("OTP_WEBHOOK_URL", "https://mailer.example.com/send-code"),
  localWebhook: () => vi.stubEnv("OTP_WEBHOOK_URL", "http://localhost:4010/send-code"),
  productionSupabase() {
    env.production();
    env.supabase();
    env.secrets();
    env.webhook();
  },
  productionDemo() {
    env.production();
    env.demoOptIn();
    env.secrets();
  },
};

// Replaces fetch so sign-in codes sent to the webhook can be read back without any network.
export function captureOtpDelivery() {
  env.localWebhook();
  const sent: { to: string; code: string }[] = [];
  const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    sent.push({ to: body.to, code: body.code });
    return new Response(null, { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    sent,
    fetchMock,
    last: () => sent[sent.length - 1],
  };
}

export function blockNetwork() {
  const fetchMock = vi.fn(async () => {
    throw new Error("network access is blocked in tests");
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

type Handler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>;

export interface CallInit {
  method?: string;
  path?: string;
  json?: unknown;
  rawBody?: string;
  form?: FormData;
  headers?: Record<string, string>;
  cookie?: string;
  ip?: string;
  id?: string;
}

export interface Reply {
  status: number;
  headers: Headers;
  json: any;
  text: string;
  bytes: Uint8Array;
  cookie(name: string): { value: string; raw: string } | undefined;
}

export function request(init: CallInit = {}): NextRequest {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  if (init.ip) headers.set("x-forwarded-for", init.ip);

  let body: BodyInit | undefined;
  if (init.json !== undefined) {
    body = JSON.stringify(init.json);
    headers.set("content-type", "application/json");
  } else if (init.rawBody !== undefined) {
    body = init.rawBody;
    headers.set("content-type", "application/json");
  } else if (init.form) {
    body = init.form;
  }

  return new NextRequest(new URL(init.path ?? "/api/test", ORIGIN), {
    method: init.method ?? "GET",
    headers,
    body,
  });
}

export async function reply(response: Response): Promise<Reply> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  const isJson = (response.headers.get("content-type") ?? "").includes("json");
  const setCookies = response.headers.getSetCookie();
  return {
    status: response.status,
    headers: response.headers,
    json: isJson ? JSON.parse(text) : undefined,
    text,
    bytes,
    cookie(name) {
      const raw = setCookies.find((c) => c.startsWith(`${name}=`));
      return raw ? { raw, value: raw.slice(name.length + 1).split(";")[0] } : undefined;
    },
  };
}

export async function call(handler: Handler, init: CallInit = {}): Promise<Reply> {
  const response = await handler(request(init), { params: Promise.resolve({ id: init.id ?? "" }) });
  return reply(response);
}

export async function staffCookie(role: "recruiter" | "hiring_manager"): Promise<string> {
  const { demoCredentials, getStore } = await lib.store();
  const { SESSION_COOKIE } = await lib.auth();
  const { email, password } = demoCredentials(role);
  const session = await getStore().signIn(email, password);
  if (!session) throw new Error("demo sign-in failed");
  return `${SESSION_COOKIE}=${session.token}`;
}

export async function candidateCookie(email: string): Promise<string> {
  const { CANDIDATE_COOKIE, createCandidateToken } = await lib.candidateSession();
  return `${CANDIDATE_COOKIE}=${createCandidateToken(email)}`;
}

export const PDF_BYTES = new TextEncoder().encode(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);

export function pdfFile(name = "resume.pdf", bytes: Uint8Array = PDF_BYTES): File {
  return new File([bytes as BlobPart], name, { type: "application/pdf" });
}

export function applicationForm(fields: Record<string, string>, resume?: File): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (resume) form.set("resume", resume);
  return form;
}

export async function findJob(slug: string, cookie: string) {
  const { GET } = await routes.jobs();
  const { json } = await call(GET, { path: "/api/jobs?status=all", cookie });
  const job = json.data.find((j: { slug: string }) => j.slug === slug);
  if (!job) throw new Error(`seed job ${slug} not found`);
  return job as { id: string; slug: string; status: string; title: string };
}

export async function findApplication(cookie: string, email: string, jobTitle?: string) {
  const { GET } = await routes.applications();
  const { json } = await call(GET, { path: "/api/applications?page_size=100", cookie });
  const app = json.data.find(
    (a: { email: string; job: { title: string } }) => a.email === email && (!jobTitle || a.job.title === jobTitle),
  );
  if (!app) throw new Error(`seed application for ${email} not found`);
  return app as { id: string; status: string; email: string; admin_notes: string | null };
}

export const NEW_JOB = {
  title: "Finance Analyst",
  department: "Finance",
  location: "Boston, MA",
  employment_type: "full_time",
  work_mode: "hybrid",
  status: "open",
};

export async function createJob(recruiter: string, extra: Record<string, unknown> = {}) {
  const { POST } = await routes.jobs();
  const reply = await call(POST, { method: "POST", json: { ...NEW_JOB, ...extra }, cookie: recruiter });
  if (reply.status !== 201) throw new Error(`job creation failed with ${reply.status}`);
  return reply.json.data as { id: string; slug: string; status: string; published_at: string | null };
}

export async function apply(jobId: string, email: string, resume: File | undefined = pdfFile(), ip?: string) {
  const { POST } = await routes.applications();
  const reply = await call(POST, {
    method: "POST",
    form: applicationForm({ job_id: jobId, full_name: "Jordan Reyes", email }, resume),
    ip,
  });
  if (reply.status !== 201) throw new Error(`application failed with ${reply.status}`);
  return reply.json.data.id as string;
}

export async function setStatus(recruiter: string, id: string, status: string) {
  const { PATCH } = await routes.application();
  const reply = await call(PATCH, { method: "PATCH", id, json: { status }, cookie: recruiter });
  if (reply.status !== 200) throw new Error(`status change failed with ${reply.status}`);
  return reply;
}

export async function resumeStatus(cookie: string, id: string, query = "") {
  const { GET } = await routes.resume();
  return call(GET, { id, cookie, path: `/api/applications/${id}/resume${query}` });
}

export async function applicationDetail(recruiter: string, id: string) {
  const { GET } = await routes.application();
  const reply = await call(GET, { id, cookie: recruiter });
  if (reply.status !== 200) throw new Error(`detail failed with ${reply.status}`);
  return reply.json.data as {
    application: { status: string; scorecard_count: number; resume_filename: string | null; resume_size: number | null };
    scorecards: { id: string; reviewer_email: string; technical: number; recommendation: string; summary: string; created_at: string }[];
    audit: {
      action: string;
      actor_name: string;
      actor_role: string;
      from_status: string | null;
      to_status: string | null;
      detail: string | null;
    }[];
  };
}
