import assert from "node:assert/strict";
import { request } from "playwright";

// Isolated local demo only. The screenshot job has already captured the untouched data.
const origin = "http://127.0.0.1:3000";
const api = await request.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
try {
  const jobs = await (await api.get("/api/jobs")).json();
  const submission = await api.post("/api/applications", {
    data: { job_id: jobs.data[0].id, full_name: "Workflow Test", email: "workflow@example.com" },
  });
  assert.equal(submission.status(), 201);
  const path = "/api/applications/" + (await submission.json()).data.id;
  assert.ok([401, 403].includes((await api.get(path)).status()));
  const login = await api.post("/api/auth/demo", { data: { role: "recruiter" } });
  assert.ok(login.ok());
  const update = await api.patch(path, { data: { status: "screening", admin_notes: "Review portfolio" } });
  assert.ok(update.ok());
  const { data } = await (await api.get(path)).json();
  assert.equal(data.application.status, "screening");
  assert.equal(data.application.admin_notes, "Review portfolio");
  for (const action of ["application_submitted", "stage_changed", "notes_updated"]) {
    assert.ok(data.audit.some((entry) => entry.action === action), action);
  }
} finally {
  await api.dispose();
}
