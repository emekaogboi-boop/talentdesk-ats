import { describe, expect, it } from "vitest";
import {
  apply,
  call,
  candidateCookie,
  createJob,
  findApplication,
  findJob,
  lib,
  NEW_JOB,
  resumeStatus,
  routes,
  setStatus,
  staffCookie,
  type Reply,
} from "./harness";

const MAYA = "maya.chen@example.com";
const MANAGER_EMAIL = "manager@talentdesk.dev";
const DOCX_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
const SCORECARD = {
  technical: 4,
  communication: 5,
  problem_solving: 4,
  recommendation: "hire",
  summary: "Thoughtful answers and clear trade-off reasoning throughout.",
};

type Identity = "anonymous" | "candidate" | "manager" | "recruiter";

async function identities() {
  return {
    anonymous: undefined,
    candidate: await candidateCookie(MAYA),
    manager: await staffCookie("hiring_manager"),
    recruiter: await staffCookie("recruiter"),
  } satisfies Record<Identity, string | undefined>;
}

async function fixtures() {
  const cookies = await identities();
  const mayaApp = await findApplication(cookies.recruiter, MAYA, "Senior Frontend Engineer");
  const danielApp = await findApplication(cookies.recruiter, "daniel.okafor@example.com");
  const draftJob = await findJob("data-analyst", cookies.recruiter);
  return { cookies, mayaApp, danielApp, draftJob };
}

type Fixtures = Awaited<ReturnType<typeof fixtures>>;

interface Case {
  name: string;
  expected: Record<Identity, number>;
  run: (f: Fixtures, cookie: string | undefined) => Promise<Reply>;
}

const cases: Case[] = [
  {
    name: "GET /api/applications",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (_f, cookie) => call((await routes.applications()).GET, { cookie }),
  },
  {
    name: "GET /api/applications/queues",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (_f, cookie) => call((await routes.applicationQueues()).GET, { cookie }),
  },
  {
    name: "GET /api/applications/compare",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (f, cookie) =>
      call((await routes.applicationCompare()).GET, {
        path: `/api/applications/compare?ids=${f.mayaApp.id},${f.danielApp.id}`,
        cookie,
      }),
  },
  {
    name: "GET /api/applications/export",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (_f, cookie) => call((await routes.applicationExport()).GET, { cookie }),
  },
  {
    name: "GET /api/analytics",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (_f, cookie) => call((await routes.analytics()).GET, { cookie }),
  },
  {
    name: "GET /api/applications/[id]",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (f, cookie) => call((await routes.application()).GET, { id: f.mayaApp.id, cookie }),
  },
  {
    name: "PATCH /api/applications/[id]",
    expected: { anonymous: 401, candidate: 422, manager: 401, recruiter: 200 },
    run: async (f, cookie) =>
      call((await routes.application()).PATCH, {
        method: "PATCH",
        id: f.danielApp.id,
        json: { admin_notes: "Reviewed" },
        cookie,
      }),
  },
  {
    name: "GET /api/applications/[id]/resume",
    expected: { anonymous: 401, candidate: 401, manager: 200, recruiter: 200 },
    run: async (f, cookie) => call((await routes.resume()).GET, { id: f.mayaApp.id, cookie }),
  },
  {
    name: "GET /api/jobs?status=all",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (_f, cookie) => call((await routes.jobs()).GET, { path: "/api/jobs?status=all", cookie }),
  },
  {
    name: "POST /api/jobs",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 201 },
    run: async (_f, cookie) => call((await routes.jobs()).POST, { method: "POST", json: NEW_JOB, cookie }),
  },
  {
    name: "GET /api/jobs/[id] for a draft",
    expected: { anonymous: 404, candidate: 404, manager: 404, recruiter: 200 },
    run: async (f, cookie) => call((await routes.job()).GET, { id: f.draftJob.id, cookie }),
  },
  {
    name: "PATCH /api/jobs/[id]",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (f, cookie) =>
      call((await routes.job()).PATCH, { method: "PATCH", id: f.draftJob.id, json: { title: "Data Analyst II" }, cookie }),
  },
  {
    name: "DELETE /api/jobs/[id]",
    expected: { anonymous: 401, candidate: 401, manager: 403, recruiter: 200 },
    run: async (f, cookie) => call((await routes.job()).DELETE, { method: "DELETE", id: f.draftJob.id, cookie }),
  },
  {
    name: "GET /api/manager",
    expected: { anonymous: 401, candidate: 401, manager: 200, recruiter: 403 },
    run: async (_f, cookie) => call((await routes.manager()).GET, { cookie }),
  },
  {
    name: "PUT /api/manager/applications/[id]/scorecard",
    expected: { anonymous: 401, candidate: 401, manager: 200, recruiter: 403 },
    run: async (f, cookie) =>
      call((await routes.scorecard()).PUT, { method: "PUT", id: f.mayaApp.id, json: SCORECARD, cookie }),
  },
  {
    name: "GET /api/portal",
    expected: { anonymous: 401, candidate: 200, manager: 401, recruiter: 401 },
    run: async (_f, cookie) => call((await routes.portal()).GET, { cookie }),
  },
  {
    name: "GET /api/status",
    expected: { anonymous: 401, candidate: 200, manager: 401, recruiter: 401 },
    run: async (_f, cookie) => call((await routes.status()).GET, { cookie }),
  },
  {
    name: "PATCH /api/portal/profile",
    expected: { anonymous: 401, candidate: 200, manager: 401, recruiter: 401 },
    run: async (_f, cookie) =>
      call((await routes.portalProfile()).PATCH, { method: "PATCH", json: { location: "Austin, TX" }, cookie }),
  },
];

describe("role based access", () => {
  it.each(cases)("$name", async ({ expected, run }) => {
    const f = await fixtures();
    const order: Identity[] = ["anonymous", "candidate", "manager", "recruiter"];
    const actual: Partial<Record<Identity, number>> = {};
    for (const identity of order) actual[identity] = (await run(f, f.cookies[identity])).status;
    expect(actual).toEqual(expected);
  });

  it("rejects tampered and unsigned staff cookies", async () => {
    const { GET } = await routes.applications();
    const recruiter = await staffCookie("recruiter");
    const [name, token] = recruiter.split("=");
    const [payload, sig] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: "recruiter@talentdesk.dev", exp: Date.now() + 1e9, role: "recruiter" }),
    ).toString("base64url");

    for (const bad of [`${forgedPayload}.${sig}`, `${payload}.`, payload, `${payload}.${sig}.x`, "garbage"]) {
      expect((await call(GET, { cookie: `${name}=${bad}` })).status).toBe(401);
    }
  });

  it("takes the role from the account, not the token", async () => {
    const { createHmac } = await import("node:crypto");
    const { authSecret } = await lib.config();
    const payload = Buffer.from(JSON.stringify({ sub: MANAGER_EMAIL, exp: Date.now() + 1e9, role: "recruiter" })).toString(
      "base64url",
    );
    const sig = createHmac("sha256", Buffer.from(authSecret())).update(payload).digest("base64url");
    const { GET } = await routes.applications();
    const reply = await call(GET, { cookie: `td_session=${payload}.${sig}` });
    expect(reply.status).toBe(403);
  });
});

describe("public job endpoints", () => {
  it("lists only open jobs and hides the hiring manager assignment", async () => {
    const { GET } = await routes.jobs();
    const reply = await call(GET, { path: "/api/jobs" });
    expect(reply.status).toBe(200);
    const slugs = reply.json.data.map((j: { slug: string }) => j.slug);
    expect(slugs).toContain("senior-frontend-engineer");
    expect(slugs).not.toContain("data-analyst");
    expect(slugs).not.toContain("operations-coordinator");
    expect(reply.text).not.toContain("hiring_manager_email");
  });

  it("returns 404 for draft and closed jobs, by id and by slug", async () => {
    const { GET } = await routes.job();
    for (const slug of ["data-analyst", "operations-coordinator", "missing-job"]) {
      expect((await call(GET, { id: slug })).status).toBe(404);
    }
    expect((await call(GET, { id: "senior-frontend-engineer" })).status).toBe(200);
  });

  it("rejects unknown status filters from recruiters", async () => {
    const { GET } = await routes.jobs();
    const reply = await call(GET, { path: "/api/jobs?status=archived", cookie: await staffCookie("recruiter") });
    expect(reply.status).toBe(422);
  });
});

describe("object level access (IDOR)", () => {
  it("answers 404 for malformed and unknown ids on every id route", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const unknown = "11111111-1111-4111-8111-111111111111";

    for (const id of ["not-a-uuid", "../etc/passwd", unknown]) {
      expect((await call((await routes.application()).GET, { id, cookie: recruiter })).status).toBe(404);
      expect((await call((await routes.application()).PATCH, { method: "PATCH", id, json: { status: "screening" }, cookie: recruiter })).status).toBe(404);
      expect((await resumeStatus(recruiter, id)).status).toBe(404);
      expect((await call((await routes.scorecard()).PUT, { method: "PUT", id, json: SCORECARD, cookie: manager })).status).toBe(404);
    }
    for (const id of ["not-a-uuid", unknown]) {
      expect((await call((await routes.job()).PATCH, { method: "PATCH", id, json: { title: "Nope" }, cookie: recruiter })).status).toBe(404);
      expect((await call((await routes.job()).DELETE, { method: "DELETE", id, cookie: recruiter })).status).toBe(404);
    }
  });

  it("keeps a candidate from reading anyone's application detail or resume", async () => {
    const f = await fixtures();
    const cookie = f.cookies.candidate;
    expect((await call((await routes.application()).GET, { id: f.mayaApp.id, cookie })).status).toBe(401);
    expect((await resumeStatus(cookie, f.mayaApp.id)).status).toBe(401);
    expect((await resumeStatus(cookie, f.danielApp.id)).status).toBe(401);
  });

  it("shows a hiring manager only candidates on their own open roles in review stages", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const { GET } = await routes.manager();
    const reply = await call(GET, { cookie: manager });

    const names = reply.json.data.candidates.map((c: { full_name: string }) => c.full_name);
    expect(names).toEqual(expect.arrayContaining(["Amara Obi", "Tomás Rivera", "Hannah Park", "Maya Chen"]));
    for (const hidden of ["Daniel Okafor", "Ravi Menon", "Liam Walsh", "James Whitfield", "Chloe Dubois", "Elena Petrova"]) {
      expect(names).not.toContain(hidden);
    }
    expect(reply.json.data.roles.map((r: { job: { title: string } }) => r.job.title).sort()).toEqual([
      "Product Designer",
      "Senior Frontend Engineer",
    ]);

    expect(reply.text).not.toContain("admin_notes");
    expect(reply.text).not.toContain("Strongest technical screen");
    expect(reply.text).not.toContain('"audit"');

    const hidden = await findApplication(recruiter, "daniel.okafor@example.com");
    expect((await resumeStatus(manager, hidden.id)).status).toBe(404);
  });

  it("blocks a manager from resumes and scorecards on roles assigned to nobody", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const job = await createJob(recruiter);
    const applicationId = await apply(job.id, "casey.lin@example.com");
    await setStatus(recruiter, applicationId, "manager_review");

    expect((await resumeStatus(manager, applicationId)).status).toBe(404);
    const scorecard = await call((await routes.scorecard()).PUT, {
      method: "PUT",
      id: applicationId,
      json: SCORECARD,
      cookie: manager,
    });
    expect(scorecard.status).toBe(404);
    expect((await resumeStatus(recruiter, applicationId)).status).toBe(200);

    const workspace = await call((await routes.manager()).GET, { cookie: manager });
    expect(workspace.json.data.candidates.map((c: { id: string }) => c.id)).not.toContain(applicationId);
  });

  it("follows the assignment: assigned, reassigned and closed roles", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const job = await createJob(recruiter, { hiring_manager_email: MANAGER_EMAIL });
    const applicationId = await apply(job.id, "casey.lin@example.com");

    expect((await resumeStatus(manager, applicationId)).status).toBe(404);

    await setStatus(recruiter, applicationId, "manager_review");
    expect((await resumeStatus(manager, applicationId)).status).toBe(200);

    await setStatus(recruiter, applicationId, "recruiter_review");
    expect((await resumeStatus(manager, applicationId)).status).toBe(404);

    await setStatus(recruiter, applicationId, "shortlisted");
    expect((await resumeStatus(manager, applicationId)).status).toBe(200);

    const { PATCH, DELETE } = await routes.job();
    await call(PATCH, { method: "PATCH", id: job.id, json: { hiring_manager_email: "someone.else@example.com" }, cookie: recruiter });
    expect((await resumeStatus(manager, applicationId)).status).toBe(404);

    await call(PATCH, { method: "PATCH", id: job.id, json: { hiring_manager_email: MANAGER_EMAIL }, cookie: recruiter });
    expect((await resumeStatus(manager, applicationId)).status).toBe(200);

    await call(DELETE, { method: "DELETE", id: job.id, cookie: recruiter });
    expect((await resumeStatus(manager, applicationId)).status).toBe(404);
  });
});

describe("private resume access", () => {
  it("streams a PDF inline with private, non-cacheable headers", async () => {
    const f = await fixtures();
    const reply = await resumeStatus(f.cookies.recruiter, f.mayaApp.id);
    expect(reply.status).toBe(200);
    expect(reply.headers.get("content-type")).toBe("application/pdf");
    expect(reply.headers.get("cache-control")).toBe("private, no-store");
    expect(reply.headers.get("x-content-type-options")).toBe("nosniff");
    expect(reply.headers.get("content-disposition")).toMatch(/^inline; filename="maya-chen-resume\.pdf"/);
    expect(new TextDecoder().decode(reply.bytes.subarray(0, 5))).toBe("%PDF-");
  });

  it("forces a download when asked", async () => {
    const f = await fixtures();
    const reply = await resumeStatus(f.cookies.manager, f.mayaApp.id, "?download=1");
    expect(reply.status).toBe(200);
    expect(reply.headers.get("content-disposition")).toMatch(/^attachment;/);
  });

  it("never renders a DOCX inline", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, "casey.lin@example.com", new File([DOCX_BYTES as BlobPart], "cv.docx"));
    const reply = await resumeStatus(recruiter, id);
    expect(reply.status).toBe(200);
    expect(reply.headers.get("content-disposition")).toMatch(/^attachment; filename="cv\.docx"/);
    expect(reply.headers.get("content-type")).toContain("wordprocessingml");
  });

  it("returns 404 when the application has no uploaded resume", async () => {
    const f = await fixtures();
    expect((await resumeStatus(f.cookies.recruiter, f.danielApp.id)).status).toBe(404);
  });
});
