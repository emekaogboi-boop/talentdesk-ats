import { describe, expect, it, vi } from "vitest";
import { computeAnalytics } from "@/lib/analytics";
import { buildComparison } from "@/lib/compare";
import { csvCell } from "@/lib/csv";
import { APPLICATION_STATUSES, type AnalyticsInput } from "@/lib/types";
import {
  apply,
  applicationDetail,
  applicationForm,
  blockNetwork,
  call,
  candidateCookie,
  createJob,
  findApplication,
  findJob,
  NEW_JOB,
  pdfFile,
  PDF_BYTES,
  resumeStatus,
  routes,
  setStatus,
  staffCookie,
} from "./harness";

const MANAGER_EMAIL = "manager@talentdesk.dev";
const CASEY = "casey.lin@example.com";
const SCORECARD = {
  technical: 4,
  communication: 5,
  problem_solving: 4,
  recommendation: "hire",
  summary: "Thoughtful answers and clear trade-off reasoning throughout.",
};
const PIPELINE = [
  "screening",
  "recruiter_review",
  "manager_review",
  "shortlisted",
  "interview_scheduled",
  "interview_completed",
  "offer_pending",
  "offer_sent",
  "hired",
];

async function publicJobs() {
  const { GET } = await routes.jobs();
  const reply = await call(GET, { path: "/api/jobs" });
  return reply.json.data.map((j: { id: string }) => j.id) as string[];
}

async function publicJobStatus(idOrSlug: string) {
  const { GET } = await routes.job();
  return (await call(GET, { id: idOrSlug })).status;
}

async function submit(fields: Record<string, string>, resume?: File, ip?: string) {
  const { POST } = await routes.applications();
  return call(POST, { method: "POST", form: applicationForm(fields, resume), ip });
}

async function queueCounts(recruiter: string) {
  const { GET } = await routes.applicationQueues();
  return (await call(GET, { cookie: recruiter })).json.data as Record<"review" | "feedback" | "offers", number>;
}

async function candidateTimeline(email: string, applicationId: string) {
  const { GET } = await routes.portal();
  const reply = await call(GET, { cookie: await candidateCookie(email) });
  const application = reply.json.data.applications.find((a: { id: string }) => a.id === applicationId);
  return application.timeline as { kind: string; title: string }[];
}

describe("job lifecycle", () => {
  it("moves a job through draft, published, closed and reopened", async () => {
    const recruiter = await staffCookie("recruiter");
    const { PATCH, DELETE } = await routes.job();

    const created = await createJob(recruiter, { status: undefined });
    expect(created).toMatchObject({ status: "draft", published_at: null, slug: "finance-analyst" });

    expect(await publicJobs()).not.toContain(created.id);
    expect(await publicJobStatus(created.id)).toBe(404);
    expect(await publicJobStatus(created.slug)).toBe(404);
    const draftApply = await submit({ job_id: created.id, full_name: "Casey Lin", email: CASEY });
    expect(draftApply.status).toBe(404);

    const listed = await call((await routes.jobs()).GET, { path: "/api/jobs?status=draft", cookie: recruiter });
    expect(listed.json.data.map((j: { id: string }) => j.id)).toContain(created.id);

    const published = await call(PATCH, { method: "PATCH", id: created.id, json: { status: "open" }, cookie: recruiter });
    expect(published.status).toBe(200);
    expect(published.json.data.status).toBe("open");
    const publishedAt = published.json.data.published_at;
    expect(publishedAt).toEqual(expect.any(String));
    expect(await publicJobs()).toContain(created.id);
    expect(await publicJobStatus(created.id)).toBe(200);
    expect(await publicJobStatus(created.slug)).toBe(200);
    const accepted = await submit({ job_id: created.id, full_name: "Casey Lin", email: CASEY });
    expect(accepted.status).toBe(201);

    const closed = await call(DELETE, { method: "DELETE", id: created.id, cookie: recruiter });
    expect(closed.status).toBe(200);
    expect(closed.json.data.status).toBe("closed");
    expect(await publicJobs()).not.toContain(created.id);
    expect(await publicJobStatus(created.id)).toBe(404);
    const afterClose = await submit({ job_id: created.id, full_name: "Dana Kim", email: "dana.kim@example.com" });
    expect(afterClose.status).toBe(404);

    const kept = await call((await routes.applications()).GET, {
      path: `/api/applications?job_id=${created.id}`,
      cookie: recruiter,
    });
    expect(kept.json.total).toBe(1);
    const stillThere = await call((await routes.job()).GET, { id: created.id, cookie: recruiter });
    expect(stillThere.json.data.status).toBe("closed");

    const reopened = await call(PATCH, { method: "PATCH", id: created.id, json: { status: "open" }, cookie: recruiter });
    expect(reopened.json.data.status).toBe("open");
    expect(reopened.json.data.published_at).toBe(publishedAt);
    expect(await publicJobs()).toContain(created.id);
    const again = await submit({ job_id: created.id, full_name: "Dana Kim", email: "dana.kim@example.com" });
    expect(again.status).toBe(201);
  });

  it("closes through a status patch the same way as DELETE", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const { PATCH } = await routes.job();
    const closed = await call(PATCH, { method: "PATCH", id: job.id, json: { status: "closed" }, cookie: recruiter });
    expect(closed.json.data.status).toBe("closed");
    expect(await publicJobs()).not.toContain(job.id);
  });

  it("publishes an existing draft from the seed data", async () => {
    const recruiter = await staffCookie("recruiter");
    const draft = await findJob("data-analyst", recruiter);
    expect(draft.status).toBe("draft");
    const { PATCH } = await routes.job();
    await call(PATCH, { method: "PATCH", id: draft.id, json: { status: "open" }, cookie: recruiter });
    expect(await publicJobs()).toContain(draft.id);
  });

  it("validates job input and rejects duplicate slugs", async () => {
    const recruiter = await staffCookie("recruiter");
    const { POST } = await routes.jobs();
    const { PATCH } = await routes.job();

    const empty = await call(POST, { method: "POST", json: {}, cookie: recruiter });
    expect(empty.status).toBe(422);
    expect(Object.keys(empty.json.fields)).toEqual(expect.arrayContaining(["title", "department", "location"]));

    for (const bad of [{ status: "archived" }, { slug: "Not A Slug" }, { salary_min: 90000, salary_max: 50000 }, { work_mode: "moon" }]) {
      const reply = await call(POST, { method: "POST", json: { ...NEW_JOB, ...bad }, cookie: recruiter });
      expect(reply.status).toBe(422);
    }

    const first = await call(POST, { method: "POST", json: { ...NEW_JOB, slug: "finance-lead" }, cookie: recruiter });
    expect(first.status).toBe(201);
    const duplicate = await call(POST, { method: "POST", json: { ...NEW_JOB, slug: "finance-lead" }, cookie: recruiter });
    expect(duplicate.status).toBe(409);

    const other = await createJob(recruiter, { title: "Finance Partner" });
    const clash = await call(PATCH, { method: "PATCH", id: other.id, json: { slug: "finance-lead" }, cookie: recruiter });
    expect(clash.status).toBe(409);
    const nothing = await call(PATCH, { method: "PATCH", id: other.id, json: {}, cookie: recruiter });
    expect(nothing.status).toBe(422);
  });

  it("checks salary changes against the stored range", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter, { salary_min: 60000, salary_max: 80000 });
    const { PATCH } = await routes.job();
    const reply = await call(PATCH, { method: "PATCH", id: job.id, json: { salary_min: 95000 }, cookie: recruiter });
    expect(reply.status).toBe(422);
  });

  it("gives duplicate titles distinct slugs", async () => {
    const recruiter = await staffCookie("recruiter");
    const first = await createJob(recruiter);
    const second = await createJob(recruiter);
    expect(first.slug).toBe("finance-analyst");
    expect(second.slug).toBe("finance-analyst-2");
  });
});

describe("application submission", () => {
  it("accepts a JSON application and normalises the email", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await findJob("product-designer", recruiter);
    const { POST } = await routes.applications();
    const reply = await call(POST, {
      method: "POST",
      json: { job_id: job.id, full_name: "Jordan Reyes", email: "Jordan.Reyes@Example.COM", phone: "+1 617 555 0100" },
    });
    expect(reply.status).toBe(201);
    expect(reply.json.data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Object.keys(reply.json.data)).toEqual(["id"]);

    const stored = await findApplication(recruiter, "jordan.reyes@example.com");
    expect(stored.status).toBe("new");
  });

  it("stores a valid PDF and serves back the same bytes", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);

    const detail = await applicationDetail(recruiter, id);
    expect(detail.application.resume_filename).toBe("resume.pdf");
    expect(detail.application.resume_size).toBe(PDF_BYTES.byteLength);

    const resume = await resumeStatus(recruiter, id);
    expect(resume.status).toBe(200);
    expect(Array.from(resume.bytes)).toEqual(Array.from(PDF_BYTES));
  });

  it("keeps only the base name of an uploaded file", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY, pdfFile("../../etc/passwd.pdf"));
    expect((await applicationDetail(recruiter, id)).application.resume_filename).toBe("passwd.pdf");
  });

  it.each([
    ["a text file", () => pdfFile("notes.txt")],
    ["an executable renamed to .pdf", () => pdfFile("resume.pdf", new TextEncoder().encode("MZ\u0090\u0000 not a pdf"))],
    ["a PDF with an unsupported version header", () => pdfFile("resume.pdf", new TextEncoder().encode("%PDF-3.0\n"))],
    ["a PDF disguised as .docx", () => pdfFile("resume.docx", PDF_BYTES)],
    ["a file over 5 MB", () => pdfFile("big.pdf", new Uint8Array([...PDF_BYTES, ...new Uint8Array(5 * 1024 * 1024)]))],
  ])("rejects %s", async (_name, makeFile) => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const reply = await submit({ job_id: job.id, full_name: "Casey Lin", email: CASEY }, makeFile());
    expect(reply.status).toBe(422);
    expect(reply.json.fields.resume).toBeDefined();

    const stored = await call((await routes.applications()).GET, { path: `/api/applications?job_id=${job.id}`, cookie: recruiter });
    expect(stored.json.total).toBe(0);
  });

  it("answers 413 when the upload is far beyond the limit", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const huge = pdfFile("huge.pdf", new Uint8Array([...PDF_BYTES, ...new Uint8Array(6 * 1024 * 1024)]));
    const reply = await submit({ job_id: job.id, full_name: "Casey Lin", email: CASEY }, huge);
    expect(reply.status).toBe(413);
  });

  it("reports field and resume problems together", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const reply = await submit({ job_id: job.id, full_name: "C", email: "nope" }, pdfFile("notes.txt"));
    expect(reply.status).toBe(422);
    expect(Object.keys(reply.json.fields)).toEqual(expect.arrayContaining(["full_name", "email", "resume"]));
  });

  it("rejects unknown, malformed and unpublished jobs", async () => {
    const recruiter = await staffCookie("recruiter");
    const closed = await findJob("operations-coordinator", recruiter);
    const draft = await findJob("data-analyst", recruiter);

    expect((await submit({ job_id: "not-a-uuid", full_name: "Casey Lin", email: CASEY })).status).toBe(422);
    const unknown = "11111111-1111-4111-8111-111111111111";
    for (const id of [unknown, closed.id, draft.id]) {
      const reply = await submit({ job_id: id, full_name: "Casey Lin", email: CASEY });
      expect(reply.status).toBe(404);
      expect(reply.json.error).toBe("This job is not accepting applications");
    }
  });

  it("treats a repeat application as a success without creating a second one", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const first = await apply(job.id, CASEY);
    const second = await submit({ job_id: job.id, full_name: "Casey Lin", email: CASEY.toUpperCase() });

    expect(second.status).toBe(201);
    expect(second.json.data.id).not.toBe(first);
    const list = await call((await routes.applications()).GET, { path: `/api/applications?job_id=${job.id}`, cookie: recruiter });
    expect(list.json.total).toBe(1);
  });

  it("records the submission in the audit log and the candidate timeline", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);

    const detail = await applicationDetail(recruiter, id);
    expect(detail.audit).toHaveLength(1);
    expect(detail.audit[0]).toMatchObject({ action: "application_submitted", actor_name: "Jordan Reyes", actor_role: "candidate" });

    const timeline = await candidateTimeline(CASEY, id);
    expect(timeline.map((e) => e.kind)).toEqual(["submitted"]);
  });

  it("filters and pages the recruiter list", async () => {
    const recruiter = await staffCookie("recruiter");
    const { GET } = await routes.applications();

    const onlyNew = await call(GET, { path: "/api/applications?status=new", cookie: recruiter });
    expect(onlyNew.json.data.length).toBeGreaterThan(0);
    expect(onlyNew.json.data.every((a: { status: string }) => a.status === "new")).toBe(true);

    const search = await call(GET, { path: "/api/applications?q=okafor", cookie: recruiter });
    expect(search.json.data.map((a: { full_name: string }) => a.full_name)).toEqual(["Daniel Okafor"]);

    const page = await call(GET, { path: "/api/applications?page=2&page_size=5", cookie: recruiter });
    expect(page.json).toMatchObject({ page: 2, page_size: 5 });
    expect(page.json.data).toHaveLength(5);
    expect(page.json.total).toBeGreaterThan(10);

    const invalid = await call(GET, { path: "/api/applications?status=teleported", cookie: recruiter });
    expect(invalid.status).toBe(422);
  });
});

describe("stage transitions and audit log", () => {
  it("records every stage change with the acting recruiter", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);

    let previous = "new";
    for (const [index, status] of PIPELINE.entries()) {
      const reply = await setStatus(recruiter, id, status);
      expect(reply.json.data.status).toBe(status);

      const { audit } = await applicationDetail(recruiter, id);
      expect(audit).toHaveLength(index + 2);
      expect(audit.find((e) => e.action === "stage_changed" && e.to_status === status)).toMatchObject({
        from_status: previous,
        actor_name: "Rachel Nguyen",
        actor_role: "recruiter",
      });
      previous = status;
    }
  });

  it("does not log a change when the stage stays the same", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    await setStatus(recruiter, id, "screening");
    await setStatus(recruiter, id, "screening");
    const { audit } = await applicationDetail(recruiter, id);
    expect(audit.filter((e) => e.action === "stage_changed")).toHaveLength(1);
  });

  it("logs note edits separately and only when they change", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    const { PATCH } = await routes.application();
    const patch = (json: unknown) => call(PATCH, { method: "PATCH", id, json, cookie: recruiter });

    await patch({ admin_notes: "Strong referral from the design team." });
    await patch({ admin_notes: "Strong referral from the design team." });
    await patch({ status: "screening", admin_notes: "Phone screen booked." });

    const { audit } = await applicationDetail(recruiter, id);
    expect(audit.filter((e) => e.action === "notes_updated")).toHaveLength(2);
    expect(audit.filter((e) => e.action === "stage_changed")).toHaveLength(1);
    expect(audit.find((e) => e.action === "notes_updated")?.detail).toBe("Internal notes updated");
    expect(audit.some((e) => e.detail?.includes("referral"))).toBe(false);
  });

  it("rejects invalid stage changes", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    const { PATCH } = await routes.application();

    for (const json of [{ status: "teleported" }, {}, { status: 7 }]) {
      expect((await call(PATCH, { method: "PATCH", id, json, cookie: recruiter })).status).toBe(422);
    }
    const unknown = await call(PATCH, {
      method: "PATCH",
      id: "11111111-1111-4111-8111-111111111111",
      json: { status: "screening" },
      cookie: recruiter,
    });
    expect(unknown.status).toBe(404);
    expect((await applicationDetail(recruiter, id)).application.status).toBe("new");
  });

  it("only tells the candidate about changes they can see", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    const kinds = async () => (await candidateTimeline(CASEY, id)).length;

    expect(await kinds()).toBe(1);
    await setStatus(recruiter, id, "screening");
    expect(await kinds()).toBe(2);
    await setStatus(recruiter, id, "recruiter_review");
    await setStatus(recruiter, id, "manager_review");
    await setStatus(recruiter, id, "shortlisted");
    expect(await kinds()).toBe(2);
    await setStatus(recruiter, id, "interview_scheduled");
    expect(await kinds()).toBe(3);

    const timeline = await candidateTimeline(CASEY, id);
    expect(JSON.stringify(timeline)).not.toMatch(/manager_review|shortlisted|recruiter_review/);
  });

  it("logs a candidate withdrawal and blocks a second one", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    await setStatus(recruiter, id, "screening");

    const { PATCH } = await routes.application();
    const cookie = await candidateCookie(CASEY);
    const withdrawn = await call(PATCH, { method: "PATCH", id, json: { status: "withdrawn" }, cookie });
    expect(withdrawn.status).toBe(200);

    const { audit } = await applicationDetail(recruiter, id);
    expect(audit[0]).toMatchObject({
      action: "candidate_withdrew",
      actor_role: "candidate",
      from_status: "screening",
      to_status: "withdrawn",
    });
    expect((await call(PATCH, { method: "PATCH", id, json: { status: "withdrawn" }, cookie })).status).toBe(409);
  });

  it("moves applications between the action queues", async () => {
    const recruiter = await staffCookie("recruiter");
    const before = await queueCounts(recruiter);
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);

    expect((await queueCounts(recruiter)).review).toBe(before.review + 1);
    await setStatus(recruiter, id, "manager_review");
    const waiting = await queueCounts(recruiter);
    expect(waiting.review).toBe(before.review);
    expect(waiting.feedback).toBe(before.feedback + 1);
    await setStatus(recruiter, id, "offer_pending");
    const offers = await queueCounts(recruiter);
    expect(offers.feedback).toBe(before.feedback);
    expect(offers.offers).toBe(before.offers + 1);
  });
});

describe("manager scorecards", () => {
  async function amara() {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const app = await findApplication(recruiter, "amara.obi@example.com");
    return { recruiter, manager, id: app.id };
  }

  const save = async (id: string, cookie: string, json: unknown = SCORECARD) =>
    call((await routes.scorecard()).PUT, { method: "PUT", id, json, cookie });

  it("saves a scorecard and shows it to the recruiter and the manager", async () => {
    const { recruiter, manager, id } = await amara();
    const before = await queueCounts(recruiter);

    const saved = await save(id, manager);
    expect(saved.status).toBe(200);
    expect(saved.json.data).toMatchObject({
      application_id: id,
      reviewer_email: MANAGER_EMAIL,
      technical: 4,
      communication: 5,
      problem_solving: 4,
      recommendation: "hire",
      summary: SCORECARD.summary,
    });

    const workspace = await call((await routes.manager()).GET, { cookie: manager });
    const mine = workspace.json.data.candidates.find((c: { id: string }) => c.id === id);
    expect(mine.my_scorecard).toEqual(saved.json.data);

    const detail = await applicationDetail(recruiter, id);
    expect(detail.application.scorecard_count).toBe(1);
    expect(detail.scorecards).toHaveLength(1);
    expect(detail.scorecards[0]).toMatchObject({ reviewer_email: MANAGER_EMAIL, technical: 4 });
    expect(detail.audit[0]).toMatchObject({
      action: "scorecard_submitted",
      actor_name: "Marcus Hale",
      actor_role: "hiring_manager",
      detail: "Hire (technical 4, communication 5, problem solving 4)",
    });

    expect((await queueCounts(recruiter)).feedback).toBe(before.feedback - 1);
  });

  it("replaces the same reviewer's scorecard instead of adding another", async () => {
    const { recruiter, manager, id } = await amara();
    const first = await save(id, manager);
    const second = await save(id, manager, { ...SCORECARD, technical: 2, recommendation: "no_hire", summary: "Changed my mind after the follow-up call." });

    expect(second.status).toBe(200);
    expect(second.json.data.id).toBe(first.json.data.id);
    expect(second.json.data.created_at).toBe(first.json.data.created_at);
    expect(second.json.data.updated_at > first.json.data.updated_at).toBe(true);
    expect(second.json.data).toMatchObject({ technical: 2, recommendation: "no_hire" });

    const detail = await applicationDetail(recruiter, id);
    expect(detail.scorecards).toHaveLength(1);
    expect(detail.scorecards[0].summary).toBe("Changed my mind after the follow-up call.");
    expect(detail.application.scorecard_count).toBe(1);
    const submitted = detail.audit.filter((e) => e.action === "scorecard_submitted");
    expect(submitted).toHaveLength(2);
    expect(submitted.map((e) => e.detail)).toContain(
      "Updated: No Hire (technical 2, communication 5, problem solving 4)",
    );
    expect(detail.audit[0].detail).toBe("Updated: No Hire (technical 2, communication 5, problem solving 4)");
  });

  it("keeps the seeded scorecard on its own application", async () => {
    const recruiter = await staffCookie("recruiter");
    const elena = await findApplication(recruiter, "elena.petrova@example.com");
    const detail = await applicationDetail(recruiter, elena.id);
    expect(detail.scorecards).toHaveLength(1);
    expect(detail.scorecards[0].recommendation).toBe("strong_hire");
  });

  it.each([
    ["a rating of 0", { technical: 0 }, "technical"],
    ["a rating of 6", { communication: 6 }, "communication"],
    ["a fractional rating", { problem_solving: 3.5 }, "problem_solving"],
    ["a rating sent as text", { technical: "4" }, "technical"],
    ["an unknown recommendation", { recommendation: "maybe" }, "recommendation"],
    ["a summary that is too short", { summary: "ok" }, "summary"],
  ])("rejects %s and stores nothing", async (_name, change, field) => {
    const { recruiter, manager, id } = await amara();
    const reply = await save(id, manager, { ...SCORECARD, ...change });
    expect(reply.status).toBe(422);
    expect(reply.json.fields[field]).toBeDefined();
    expect((await applicationDetail(recruiter, id)).scorecards).toHaveLength(0);
  });

  it("requires every field", async () => {
    const { manager, id } = await amara();
    const reply = await save(id, manager, {});
    expect(reply.status).toBe(422);
    expect(Object.keys(reply.json.fields)).toEqual(
      expect.arrayContaining(["technical", "communication", "problem_solving", "recommendation", "summary"]),
    );
  });

  it("refuses candidates who are not in a reviewable stage", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const daniel = await findApplication(recruiter, "daniel.okafor@example.com");

    expect((await save(daniel.id, manager)).status).toBe(404);
    expect((await applicationDetail(recruiter, daniel.id)).scorecards).toHaveLength(0);
  });

  it("refuses recruiters", async () => {
    const { recruiter, id } = await amara();
    expect((await save(id, recruiter)).status).toBe(403);
    expect((await applicationDetail(recruiter, id)).scorecards).toHaveLength(0);
  });

  it("stops accepting scorecards once the candidate leaves the review stages", async () => {
    const { recruiter, manager, id } = await amara();
    await setStatus(recruiter, id, "rejected");
    expect((await save(id, manager)).status).toBe(404);
  });

  it("keeps scorecards away from the candidate", async () => {
    const { manager, id } = await amara();
    await save(id, manager);
    const { GET } = await routes.portal();
    const reply = await call(GET, { cookie: await candidateCookie("amara.obi@example.com") });
    expect(reply.status).toBe(200);
    expect(reply.text).not.toContain(SCORECARD.summary);
    expect(reply.text).not.toContain("scorecard");
    expect(reply.text).not.toContain("technical");
  });
});

const futureTime = (days = 3) => new Date(Date.now() + days * 86_400_000).toISOString();

const interviewBooking = (extra: Record<string, unknown> = {}) => ({
  scheduled_at: futureTime(),
  format: "video",
  interviewer_email: MANAGER_EMAIL,
  meeting_link: "https://meet.example.com/screen-1",
  notes: "Bring a laptop with an editor installed.",
  ...extra,
});

async function patchApplication(cookie: string, id: string, json: unknown) {
  return call((await routes.application()).PATCH, { method: "PATCH", id, json, cookie });
}

async function candidateApplication(email: string, id: string) {
  const reply = await call((await routes.portal()).GET, { cookie: await candidateCookie(email) });
  return reply.json.data.applications.find((a: { id: string }) => a.id === id);
}

describe("interview scheduling", () => {
  it("saves the booking, audits it and shows it to the candidate without the interviewer", async () => {
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);
    const booking = interviewBooking();

    const reply = await patchApplication(recruiter, id, { status: "interview_scheduled", interview: booking });
    expect(reply.status).toBe(200);
    expect(reply.json.data).toMatchObject({
      status: "interview_scheduled",
      interview_at: booking.scheduled_at,
      interview_format: "video",
      interviewer_email: MANAGER_EMAIL,
      interview_link: booking.meeting_link,
      interview_notes: booking.notes,
    });

    const { audit } = await applicationDetail(recruiter, id);
    const entry = audit.find((e) => e.action === "interview_scheduled");
    expect(entry).toMatchObject({ actor_role: "recruiter" });
    expect(entry?.detail).toContain("Video call");
    expect(entry?.detail).toContain(MANAGER_EMAIL);

    const portal = await candidateApplication(CASEY, id);
    expect(portal.interview).toEqual({
      scheduled_at: booking.scheduled_at,
      format: "video",
      meeting_link: booking.meeting_link,
      notes: booking.notes,
    });
    expect(portal.next_action).toMatch(/interview is booked/i);
    expect(portal.timeline.map((e: { title: string }) => e.title)).toContain("Interview scheduled");
    expect(JSON.stringify(portal)).not.toContain(MANAGER_EMAIL);
  });

  it("shows the seeded booking in the candidate portal", async () => {
    const recruiter = await staffCookie("recruiter");
    const maya = await findApplication(recruiter, "maya.chen@example.com", "Senior Frontend Engineer");
    const portal = await candidateApplication("maya.chen@example.com", maya.id);
    expect(portal.interview).toMatchObject({ format: "video", meeting_link: expect.stringMatching(/^https:/) });
  });

  it.each([
    ["a time in the past", { scheduled_at: futureTime(-1) }, "interview.scheduled_at"],
    ["a time without a timezone", { scheduled_at: "2099-03-04T15:00:00" }, "interview.scheduled_at"],
    ["an unknown format", { format: "carrier_pigeon" }, "interview.format"],
    ["an invalid interviewer email", { interviewer_email: "not-an-email" }, "interview.interviewer_email"],
    ["a script link", { meeting_link: "javascript:alert(1)" }, "interview.meeting_link"],
    ["oversized notes", { notes: "x".repeat(1001) }, "interview.notes"],
  ])("rejects %s and keeps the stage", async (_name, change, field) => {
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);

    const reply = await patchApplication(recruiter, id, {
      status: "interview_scheduled",
      interview: interviewBooking(change),
    });
    expect(reply.status).toBe(422);
    expect(reply.json.fields[field]).toBeDefined();
    expect((await applicationDetail(recruiter, id)).application.status).toBe("new");
  });

  it("only accepts booking details for the interview stage", async () => {
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);

    const wrongStage = await patchApplication(recruiter, id, { status: "screening", interview: interviewBooking() });
    expect(wrongStage.status).toBe(422);
    expect(wrongStage.json.fields.interview).toBeDefined();

    const notScheduled = await patchApplication(recruiter, id, { interview: interviewBooking() });
    expect(notScheduled.status).toBe(409);
    expect((await applicationDetail(recruiter, id)).application.status).toBe("new");
  });

  it("reschedules in place and clears the booking when the stage is re-entered without details", async () => {
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);
    await patchApplication(recruiter, id, { status: "interview_scheduled", interview: interviewBooking() });

    const later = interviewBooking({ scheduled_at: futureTime(6), format: "phone", meeting_link: null });
    const rescheduled = await patchApplication(recruiter, id, { interview: later });
    expect(rescheduled.status).toBe(200);
    expect(rescheduled.json.data).toMatchObject({ interview_at: later.scheduled_at, interview_format: "phone", interview_link: null });

    await setStatus(recruiter, id, "interview_completed");
    const completed = await applicationDetail(recruiter, id);
    expect(completed.application).toMatchObject({ status: "interview_completed", interview_at: later.scheduled_at });
    expect((await candidateApplication(CASEY, id)).interview).toBeNull();

    const reopened = await setStatus(recruiter, id, "interview_scheduled");
    expect(reopened.json.data).toMatchObject({ interview_at: null, interview_format: null, interviewer_email: null });
  });

  it("does not let a candidate send booking details", async () => {
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);
    const reply = await patchApplication(await candidateCookie(CASEY), id, {
      status: "withdrawn",
      interview: interviewBooking(),
    });
    expect(reply.status).toBe(422);
    expect((await applicationDetail(recruiter, id)).application.status).toBe("new");
  });
});

describe("notifications", () => {
  function captureWebhook() {
    vi.stubEnv("NOTIFY_WEBHOOK_URL", "http://localhost:4010/hooks");
    vi.stubEnv("NOTIFY_WEBHOOK_SECRET", "hook-secret");
    const sent: { headers: Record<string, string>; body: any }[] = [];
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      sent.push({ headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) });
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    return { sent, fetchMock };
  }

  it("logs a safe no-op when nothing is configured", async () => {
    const fetchMock = blockNetwork();
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);
    await setStatus(recruiter, id, "screening");

    expect(fetchMock).not.toHaveBeenCalled();
    const logs = vi.mocked(console.info).mock.calls.map((c) => String(c[0]));
    expect(logs.some((l) => l.includes('notification "application_received"') && l.includes(id))).toBe(true);
    expect(logs.some((l) => l.includes('notification "stage_changed"'))).toBe(true);
    expect(logs.join("\n")).not.toContain(CASEY);
  });

  it("posts receipt, stage change and interview events to the webhook", async () => {
    const { sent } = captureWebhook();
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);

    expect(sent).toHaveLength(1);
    expect(sent[0].headers.Authorization).toBe("Bearer hook-secret");
    expect(sent[0].body).toMatchObject({
      type: "application_received",
      application: { id, candidate_email: CASEY, job_title: "Finance Analyst" },
    });
    expect(sent[0].body.messages).toEqual([expect.objectContaining({ to: CASEY })]);

    await setStatus(recruiter, id, "screening");
    expect(sent[1].body).toMatchObject({ type: "stage_changed", from_status: "new", to_status: "screening" });
    expect(sent[1].body.messages).toHaveLength(1);

    await setStatus(recruiter, id, "recruiter_review");
    expect(sent[2].body).toMatchObject({ type: "stage_changed", to_status: "recruiter_review", messages: [] });

    await patchApplication(recruiter, id, { status: "interview_scheduled", interview: interviewBooking() });
    expect(sent).toHaveLength(4);
    expect(sent[3].body).toMatchObject({
      type: "interview_scheduled",
      from_status: "recruiter_review",
      to_status: "interview_scheduled",
      interview: { format: "video", interviewer_email: MANAGER_EMAIL },
    });
    expect(sent[3].body.messages.map((m: { to: string }) => m.to)).toEqual([CASEY, MANAGER_EMAIL]);
    expect(sent[3].body.messages[0].text).toContain("https://meet.example.com/screen-1");
    expect(sent[3].body.messages[0].text).not.toContain(MANAGER_EMAIL);
  });

  it("keeps duplicate applications and unchanged stages quiet", async () => {
    const { sent } = captureWebhook();
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const id = await apply(job.id, CASEY);
    await apply(job.id, CASEY);
    await patchApplication(recruiter, id, { admin_notes: "Referred by a colleague." });
    await setStatus(recruiter, id, "new");

    expect(sent.map((s) => s.body.type)).toEqual(["application_received"]);
  });

  it("never fails the request when delivery breaks", async () => {
    vi.stubEnv("NOTIFY_WEBHOOK_URL", "http://localhost:4010/hooks");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
    const recruiter = await staffCookie("recruiter");
    const id = await apply((await createJob(recruiter)).id, CASEY);
    await setStatus(recruiter, id, "screening");

    expect((await applicationDetail(recruiter, id)).application.status).toBe("screening");
    const errors = vi.mocked(console.error).mock.calls.map((c) => String(c[0]));
    expect(errors.some((e) => e.includes("webhook notification") && e.includes("500"))).toBe(true);
  });

  it("sends email over SMTP unless it is switched off", async () => {
    const sendMail = vi.fn(async () => ({}));
    vi.doMock("nodemailer", () => ({ createTransport: vi.fn(() => ({ sendMail })) }));
    vi.stubEnv("SMTP_FROM", "TalentDesk <jobs@example.com>");
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    blockNetwork();

    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    await apply(job.id, CASEY);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: "TalentDesk <jobs@example.com>", to: CASEY, subject: expect.stringContaining("Finance Analyst") }),
    );

    sendMail.mockClear();
    vi.stubEnv("NOTIFY_EMAIL", "false");
    await apply(job.id, "dana.kim@example.com");
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("pipeline search, filters and sorting", () => {
  async function list(query: string) {
    const recruiter = await staffCookie("recruiter");
    const reply = await call((await routes.applications()).GET, {
      path: `/api/applications?page_size=100&${query}`,
      cookie: recruiter,
    });
    return reply;
  }

  async function emails(query: string) {
    const reply = await list(query);
    expect(reply.status).toBe(200);
    return reply.json.data.map((a: { email: string }) => a.email) as string[];
  }

  it("searches names, emails, skills and recruiter notes", async () => {
    expect((await emails("q=okafor")).sort()).toEqual(["daniel.okafor@example.com"]);
    expect(await emails("q=chloe.dubois")).toEqual(["chloe.dubois@example.com"]);
    expect((await emails("q=mentoring")).sort()).toEqual(["amara.obi@example.com", "elena.petrova@example.com"]);
    expect(await emails("q=strongest%20technical")).toEqual(["amara.obi@example.com"]);
    expect(await emails("q=nobody-has-this")).toEqual([]);
  });

  it("filters by stage, role and recommendation together", async () => {
    const recruiter = await staffCookie("recruiter");
    const frontend = await findJob("senior-frontend-engineer", recruiter);

    expect((await emails("recommendation=hire")).sort()).toEqual(["maya.chen@example.com", "tomas.rivera@example.com"]);
    expect(await emails("recommendation=strong_hire")).toEqual(["elena.petrova@example.com"]);
    expect(await emails("recommendation=no_hire")).toEqual([]);
    expect(await emails("recommendation=hire&status=shortlisted")).toEqual(["tomas.rivera@example.com"]);
    expect(await emails(`recommendation=hire&job_id=${frontend.id}&q=react`)).toEqual(
      expect.arrayContaining(["tomas.rivera@example.com"]),
    );
    const design = await findJob("product-designer", recruiter);
    expect(await emails(`recommendation=hire&job_id=${design.id}`)).toEqual([]);
  });

  it("sorts by manager rating with unrated candidates last", async () => {
    const descending = await emails("sort=rating&dir=desc");
    expect(descending.slice(0, 3)).toEqual([
      "elena.petrova@example.com",
      "maya.chen@example.com",
      "tomas.rivera@example.com",
    ]);
    const ascending = await emails("sort=rating&dir=asc");
    expect(ascending.slice(0, 3)).toEqual([
      "tomas.rivera@example.com",
      "maya.chen@example.com",
      "elena.petrova@example.com",
    ]);
    expect(ascending).toHaveLength(descending.length);
  });

  it("sorts by pipeline order rather than alphabetically, and by applied date", async () => {
    const stages = (await list("sort=status")).json.data.map((a: { status: string }) => APPLICATION_STATUSES.indexOf(a.status as never));
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    expect(stages[0]).toBe(0);

    const reversed = (await list("sort=status&dir=desc")).json.data.map((a: { status: string }) =>
      APPLICATION_STATUSES.indexOf(a.status as never),
    );
    expect(reversed).toEqual([...reversed].sort((a, b) => b - a));

    const oldest = (await list("sort=created_at&dir=asc")).json.data.map((a: { created_at: string }) => a.created_at);
    expect(oldest).toEqual([...oldest].sort());
    const newest = (await list("")).json.data.map((a: { created_at: string }) => a.created_at);
    expect(newest).toEqual([...newest].sort().reverse());
  });

  it("recalculates the rating and recommendation when a manager saves a scorecard", async () => {
    const recruiter = await staffCookie("recruiter");
    const manager = await staffCookie("hiring_manager");
    const amara = await findApplication(recruiter, "amara.obi@example.com");

    const { PUT } = await routes.scorecard();
    await call(PUT, { method: "PUT", id: amara.id, cookie: manager, json: { ...SCORECARD, technical: 5, communication: 5, problem_solving: 5 } });
    const first = (await list("q=amara")).json.data[0];
    expect(first).toMatchObject({ scorecard_count: 1, scorecard_average: 5, scorecard_recommendation: "hire" });

    await call(PUT, { method: "PUT", id: amara.id, cookie: manager, json: { ...SCORECARD, technical: 3, communication: 3, problem_solving: 3, recommendation: "no_hire" } });
    const second = (await list("q=amara")).json.data[0];
    expect(second).toMatchObject({ scorecard_average: 3, scorecard_recommendation: "no_hire" });
    expect(await emails("recommendation=no_hire")).toEqual(["amara.obi@example.com"]);
  });

  it.each(["sort=popularity", "dir=sideways", "recommendation=maybe"])("rejects %s", async (query) => {
    expect((await list(query)).status).toBe(422);
  });
});

describe("candidate comparison", () => {
  async function ids(...emails: string[]) {
    const recruiter = await staffCookie("recruiter");
    const found = [];
    for (const email of emails) found.push((await findApplication(recruiter, email)).id);
    return { recruiter, found };
  }

  const compare = async (cookie: string, idList: string[]) =>
    call((await routes.applicationCompare()).GET, {
      path: `/api/applications/compare?ids=${idList.join(",")}`,
      cookie,
    });

  it("returns details and scorecards for up to three applicants in the requested order", async () => {
    const { recruiter, found } = await ids("tomas.rivera@example.com", "elena.petrova@example.com", "maya.chen@example.com");
    const reply = await compare(recruiter, found);
    expect(reply.status).toBe(200);
    expect(reply.json.data.map((d: { application: { id: string } }) => d.application.id)).toEqual(found);

    const columns = buildComparison(reply.json.data);
    expect(columns.map((c) => c.name)).toEqual(["Tomás Rivera", "Elena Petrova", "Maya Chen"]);
    expect(columns.map((c) => c.stage)).toEqual(["shortlisted", "offer_pending", "interview_scheduled"]);
    expect(columns.map((c) => c.average_rating)).toEqual([3.67, 4.67, 4.33]);
    expect(columns.map((c) => c.top_rated)).toEqual([false, true, false]);
    expect(columns[2].resume.file).toMatch(/maya-chen-resume\.pdf/);
    expect(columns[2].qualifications.map((q) => q.label)).toContain("Skills");
    expect(columns[1].scorecards[0]).toMatchObject({ recommendation: "strong_hire", reviewer: "Marcus Hale" });
  });

  it("does not highlight anyone when ratings tie or nobody is rated", async () => {
    const { recruiter, found } = await ids("daniel.okafor@example.com", "chloe.dubois@example.com");
    const columns = buildComparison((await compare(recruiter, found)).json.data);
    expect(columns.map((c) => c.average_rating)).toEqual([null, null]);
    expect(columns.some((c) => c.top_rated)).toBe(false);
  });

  it("refuses more than three applicants", () => {
    const detail = { application: {}, scorecards: [], audit: [] } as never;
    expect(() => buildComparison([detail, detail, detail, detail])).toThrow(RangeError);
  });

  it.each([
    ["a single applicant", (a: string[]) => [a[0]]],
    ["four applicants", (a: string[]) => [...a, "11111111-1111-4111-8111-111111111111"]],
    ["a repeated applicant", (a: string[]) => [a[0], a[0]]],
    ["a malformed id", (a: string[]) => [a[0], "not-an-id"]],
  ])("rejects %s", async (_name, pick) => {
    const { recruiter, found } = await ids("tomas.rivera@example.com", "elena.petrova@example.com", "maya.chen@example.com");
    expect((await compare(recruiter, pick(found))).status).toBe(422);
  });

  it("returns 404 when an applicant does not exist", async () => {
    const { recruiter, found } = await ids("tomas.rivera@example.com");
    expect((await compare(recruiter, [found[0], "11111111-1111-4111-8111-111111111111"])).status).toBe(404);
  });
});

describe("CSV export", () => {
  async function exportCsv(query = "") {
    const recruiter = await staffCookie("recruiter");
    const reply = await call((await routes.applicationExport()).GET, {
      path: `/api/applications/export?${query}`,
      cookie: recruiter,
    });
    const lines = reply.text.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    return { reply, header: lines[0], rows: lines.slice(1) };
  }

  it("exports exactly the filtered and sorted view as a download", async () => {
    const { reply, header, rows } = await exportCsv("recommendation=hire&sort=rating&dir=desc");
    expect(reply.status).toBe(200);
    expect(reply.headers.get("content-type")).toContain("text/csv");
    expect(reply.headers.get("content-disposition")).toMatch(/^attachment; filename="talentdesk-applicants-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect([...reply.bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(header).toBe(
      "Name,Email,Phone,Location,Role,Department,Stage,Applied,Last updated,Skills,Manager rating,Recommendation,Scorecards,Interview time,Interview format,Interviewer",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("maya.chen@example.com");
    expect(rows[0]).toContain("Interview scheduled");
    expect(rows[0]).toContain(",4.33,Hire,1,");
    expect(rows[1]).toContain("tomas.rivera@example.com");
  });

  it("applies search and stage filters and leaves recruiter notes out", async () => {
    const { rows } = await exportCsv("q=mentoring&status=offer_pending");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain("elena.petrova@example.com");

    const everyone = await exportCsv();
    expect(everyone.rows).toHaveLength(14);
    expect(everyone.rows.join("\n")).not.toContain("Strong portfolio");
    expect(everyone.rows.join("\n")).not.toContain("salary expectations");
  });

  it("writes every match, not just one page", async () => {
    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    for (let i = 0; i < 105; i++) await apply(job.id, `bulk${i}@example.com`, undefined, `10.0.${Math.floor(i / 5)}.${i % 250}`);

    const { rows } = await exportCsv(`job_id=${job.id}&page=1&page_size=5`);
    expect(rows).toHaveLength(105);
  });

  it("neutralises spreadsheet formulas and quotes awkward values", async () => {
    expect(csvCell("=HYPERLINK(\"http://evil.example\")")).toBe(`"'=HYPERLINK(""http://evil.example"")"`);
    expect(csvCell("+1 512 555 0142")).toBe("'+1 512 555 0142");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("Lovelace, Ada")).toBe('"Lovelace, Ada"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(4.5)).toBe("4.5");

    const recruiter = await staffCookie("recruiter");
    const job = await createJob(recruiter);
    const { POST } = await routes.applications();
    await call(POST, {
      method: "POST",
      form: applicationForm({ job_id: job.id, full_name: "=cmd|' /C calc'!A0", email: CASEY }),
    });
    const { rows } = await exportCsv(`job_id=${job.id}`);
    expect(rows[0].startsWith(`'=cmd`)).toBe(true);
  });
});

describe("recruitment analytics", () => {
  const day = (n: number) => new Date(Date.UTC(2027, 0, n)).toISOString();
  const now = new Date(Date.UTC(2027, 0, 31));

  const input: AnalyticsInput = {
    jobs: [
      { id: "j1", title: "Frontend Engineer", department: "Engineering", status: "open", published_at: day(1) },
      { id: "j2", title: "Data Analyst", department: "Operations", status: "draft", published_at: null },
    ],
    applications: [
      { id: "a1", job_id: "j1", status: "interview_scheduled", created_at: day(1), updated_at: day(4) },
      { id: "a2", job_id: "j1", status: "rejected", created_at: day(1), updated_at: day(5) },
      { id: "a3", job_id: "j1", status: "new", created_at: day(10), updated_at: day(10) },
    ],
    transitions: [
      { application_id: "a1", to_status: "screening", created_at: day(2) },
      { application_id: "a1", to_status: "interview_scheduled", created_at: day(4) },
      { application_id: "a2", to_status: "screening", created_at: day(3) },
      { application_id: "a2", to_status: "rejected", created_at: day(5) },
    ],
  };

  it("counts candidates who skipped a stage as having passed it", () => {
    const result = computeAnalytics(input, now);
    const byStage = Object.fromEntries(result.stages.map((s) => [s.stage, s]));

    expect(byStage.new).toMatchObject({ reached: 3, current: 1, conversion_to_next: 0.667 });
    expect(byStage.screening).toMatchObject({ reached: 2, current: 0, conversion_to_next: 0.5 });
    expect(byStage.recruiter_review).toMatchObject({ reached: 1, conversion_to_next: 1 });
    expect(byStage.interview_scheduled).toMatchObject({ reached: 1, current: 1, conversion_to_next: 0 });
    expect(byStage.interview_completed).toMatchObject({ reached: 0, conversion_to_next: null });
    expect(byStage.hired.conversion_to_next).toBeNull();
    expect(result).toMatchObject({ total_applications: 3, hired: 0, rejected: 1, withdrawn: 0, overall_conversion: 0 });
  });

  it("averages time in stage over finished and ongoing visits", () => {
    const byStage = Object.fromEntries(computeAnalytics(input, now).stages.map((s) => [s.stage, s]));
    expect(byStage.new.avg_days_in_stage).toBe(8);
    expect(byStage.screening.avg_days_in_stage).toBe(2);
    expect(byStage.recruiter_review.avg_days_in_stage).toBeNull();
    expect(byStage.interview_scheduled.avg_days_in_stage).toBe(27);
    expect(byStage.hired.avg_days_in_stage).toBeNull();
  });

  it("reports progress for open roles only", () => {
    const { roles } = computeAnalytics(input, now);
    expect(roles).toEqual([
      {
        job_id: "j1",
        title: "Frontend Engineer",
        department: "Engineering",
        days_open: 30,
        total: 3,
        active: 2,
        interviewing: 1,
        offers: 0,
        hired: 0,
        furthest_stage: "interview_scheduled",
        progress_percent: 56,
      },
    ]);
  });

  it("falls back to the current stage when the stage log is missing", () => {
    const result = computeAnalytics(
      {
        jobs: [],
        applications: [{ id: "a1", job_id: "j1", status: "offer_sent", created_at: day(1), updated_at: day(9) }],
        transitions: [],
      },
      now,
    );
    expect(result.stages.filter((s) => s.reached === 1)).toHaveLength(9);
    expect(result.stages.find((s) => s.stage === "new")?.avg_days_in_stage).toBe(8);
  });

  it("serves the figures to recruiters and reflects new applications", async () => {
    const recruiter = await staffCookie("recruiter");
    const read = async () => (await call((await routes.analytics()).GET, { cookie: recruiter })).json.data;

    const before = await read();
    expect(before.stages).toHaveLength(10);
    expect(before.roles.map((r: { title: string }) => r.title)).toContain("Senior Frontend Engineer");

    const frontend = await findJob("senior-frontend-engineer", recruiter);
    await apply(frontend.id, CASEY);
    const after = await read();
    expect(after.total_applications).toBe(before.total_applications + 1);
    expect(after.stages[0].reached).toBe(before.stages[0].reached + 1);
  });
});
