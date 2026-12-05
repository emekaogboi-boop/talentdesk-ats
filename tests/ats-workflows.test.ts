import { describe, expect, it } from "vitest";
import {
  apply,
  applicationDetail,
  applicationForm,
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
      expect(audit[0]).toMatchObject({
        action: "stage_changed",
        from_status: previous,
        to_status: status,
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
    expect(second.json.data).toMatchObject({ technical: 2, recommendation: "no_hire" });

    const detail = await applicationDetail(recruiter, id);
    expect(detail.scorecards).toHaveLength(1);
    expect(detail.scorecards[0].summary).toBe("Changed my mind after the follow-up call.");
    expect(detail.application.scorecard_count).toBe(1);
    expect(detail.audit[0].detail).toBe("Updated: No Hire (technical 2, communication 5, problem solving 4)");
    expect(detail.audit.filter((e) => e.action === "scorecard_submitted")).toHaveLength(2);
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
