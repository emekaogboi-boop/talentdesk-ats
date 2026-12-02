"use client";

import { Briefcase, Pencil, Plus, RotateCcw, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import {
  EMPLOYMENT_LABELS,
  errorMessage,
  formatDate,
  formatSalary,
  JOB_STATUS_LABELS,
  WORK_MODE_LABELS,
} from "@/lib/client";
import type { JobStatus, StaffJob, StaffJobResponse } from "@/lib/types";
import { Badge, Button, EmptyState, ErrorAlert, Modal, Spinner } from "../ui";
import { JobFormModal } from "./job-form-modal";
import { useAdminFetch } from "./use-admin-fetch";

type Job = StaffJob;
type JobResponse = StaffJobResponse;

interface Props {
  jobs: Job[] | null;
  error: string | null;
  onRetry: () => void;
  onJobSaved: (job: Job) => void;
}

type Dialog = { type: "form"; job: Job | null } | { type: "delete"; job: Job } | null;

export function JobsManager({ jobs, error, onRetry, onJobSaved }: Props) {
  const adminFetch = useAdminFetch();
  const [dialog, setDialogState] = useState<Dialog>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Opening or closing a dialog drops any error left over from a previous action.
  function setDialog(next: Dialog) {
    setActionError(null);
    setDialogState(next);
  }

  async function run(job: Job, request: () => Promise<JobResponse>) {
    setBusyId(job.id);
    setActionError(null);
    try {
      onJobSaved((await request()).data);
      setDialog(null);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const setStatus = (job: Job, status: JobStatus) =>
    run(job, () =>
      adminFetch<JobResponse>(`/api/jobs/${job.id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    );

  const remove = (job: Job) =>
    run(job, () => adminFetch<JobResponse>(`/api/jobs/${job.id}`, { method: "DELETE" }));

  return (
    <section aria-labelledby="jobs-heading">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="jobs-heading" className="text-lg font-semibold text-slate-900">
          Jobs
        </h2>
        <Button onClick={() => setDialog({ type: "form", job: null })}>
          <Plus className="size-4" aria-hidden />
          New job
        </Button>
      </div>

      {actionError && (
        <div className="mb-4">
          <ErrorAlert message={actionError} />
        </div>
      )}

      {error ? (
        <ErrorAlert message={error} onRetry={onRetry} />
      ) : jobs === null ? (
        <Spinner label="Loading jobs" />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs yet"
          hint="Create your first role to start receiving applications."
          action={<Button onClick={() => setDialog({ type: "form", job: null })}>New job</Button>}
        />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {jobs.map((job) => {
            const salary = formatSalary(job);
            const busy = busyId === job.id;
            return (
              <li key={job.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-medium text-slate-900">{job.title}</h3>
                    <Badge value={job.status} label={JOB_STATUS_LABELS[job.status]} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {job.department} · {job.location} · {WORK_MODE_LABELS[job.work_mode]} ·{" "}
                    {EMPLOYMENT_LABELS[job.employment_type]}
                    {salary && ` · ${salary}`}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Updated {formatDate(job.updated_at)}
                    {" · "}
                    {job.hiring_manager_email ? `Hiring manager: ${job.hiring_manager_email}` : "No hiring manager assigned"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => setDialog({ type: "form", job })}>
                    <Pencil className="size-3.5" aria-hidden />
                    Edit
                  </Button>
                  {job.status === "closed" ? (
                    <Button size="sm" variant="secondary" loading={busy} onClick={() => setStatus(job, "open")}>
                      {!busy && <RotateCcw className="size-3.5" aria-hidden />}
                      Reopen
                    </Button>
                  ) : (
                    <>
                      {job.status === "draft" && (
                        <Button size="sm" variant="secondary" loading={busy} onClick={() => setStatus(job, "open")}>
                          Publish
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" loading={busy} onClick={() => setStatus(job, "closed")}>
                        {!busy && <XCircle className="size-3.5" aria-hidden />}
                        Close
                      </Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => setDialog({ type: "delete", job })}>
                        <Trash2 className="size-3.5" aria-hidden />
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {dialog?.type === "form" && (
        <JobFormModal
          job={dialog.job}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            onJobSaved(saved);
            setDialog(null);
          }}
        />
      )}

      {dialog?.type === "delete" && (
        <Modal title="Delete job" onClose={() => setDialog(null)}>
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-900">{dialog.job.title}</span> will be taken off the careers page.
            Applicants are kept for your records, so the role stays in this list as Closed.
          </p>
          {actionError && (
            <div className="mt-4">
              <ErrorAlert message={actionError} />
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busyId !== null}>
              Cancel
            </Button>
            <Button
              loading={busyId === dialog.job.id}
              onClick={() => remove(dialog.job)}
              className="border-red-700 bg-red-700 hover:bg-red-800"
            >
              Delete job
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
