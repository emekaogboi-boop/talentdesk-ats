"use client";

import { useState, type FormEvent } from "react";
import {
  ClientApiError,
  EMPLOYMENT_LABELS,
  errorMessage,
  JOB_STATUS_LABELS,
  WORK_MODE_LABELS,
} from "@/lib/client";
import {
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  WORK_MODES,
  type CreateJobPayload,
  type EmploymentType,
  type JobStatus,
  type StaffJob,
  type StaffJobResponse,
  type WorkMode,
} from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass, Modal } from "../ui";
import { useAdminFetch } from "./use-admin-fetch";

type Job = StaffJob;
type JobResponse = StaffJobResponse;

interface Props {
  job: Job | null;
  onClose: () => void;
  onSaved: (job: Job) => void;
}

function toNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}

export function JobFormModal({ job, onClose, onSaved }: Props) {
  const adminFetch = useAdminFetch();
  const [title, setTitle] = useState(job?.title ?? "");
  const [department, setDepartment] = useState(job?.department ?? "");
  const [location, setLocation] = useState(job?.location ?? "");
  const [employmentType, setEmploymentType] = useState<EmploymentType>(job?.employment_type ?? "full_time");
  const [workMode, setWorkMode] = useState<WorkMode>(job?.work_mode ?? "onsite");
  const [status, setStatus] = useState<JobStatus>(job?.status ?? "open");
  const [salaryMin, setSalaryMin] = useState(job?.salary_min?.toString() ?? "");
  const [salaryMax, setSalaryMax] = useState(job?.salary_max?.toString() ?? "");
  const [currency, setCurrency] = useState(job?.salary_currency ?? "USD");
  const [summary, setSummary] = useState(job?.summary ?? "");
  const [description, setDescription] = useState(job?.description ?? "");
  const [requirements, setRequirements] = useState(job?.requirements.join("\n") ?? "");
  const [managerEmail, setManagerEmail] = useState(job?.hiring_manager_email ?? "");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);

    const payload: CreateJobPayload = {
      title,
      department,
      location,
      employment_type: employmentType,
      work_mode: workMode,
      status,
      salary_min: toNumber(salaryMin),
      salary_max: toNumber(salaryMax),
      salary_currency: currency,
      summary,
      description,
      requirements: requirements.split("\n").map((line) => line.trim()).filter(Boolean),
      hiring_manager_email: managerEmail.trim() || null,
    };

    try {
      const res = await adminFetch<JobResponse>(job ? `/api/jobs/${job.id}` : "/api/jobs", {
        method: job ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      onSaved(res.data);
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) setFieldErrors(e.fields);
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  const err = (key: string) => fieldErrors[key];

  return (
    <Modal title={job ? "Edit job" : "Create job"} onClose={saving ? () => {} : onClose} wide>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorAlert message={error} />}

        <Field label="Job title" htmlFor="job-title" error={err("title")}>
          <input id="job-title" required value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Department" htmlFor="job-department" error={err("department")}>
            <input id="job-department" required value={department} onChange={(e) => setDepartment(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Location" htmlFor="job-location" error={err("location")}>
            <input id="job-location" required value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Type" htmlFor="job-type" error={err("employment_type")}>
            <select id="job-type" value={employmentType} onChange={(e) => setEmploymentType(e.target.value as EmploymentType)} className={inputClass}>
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t} value={t}>{EMPLOYMENT_LABELS[t]}</option>
              ))}
            </select>
          </Field>
          <Field label="Work mode" htmlFor="job-mode" error={err("work_mode")}>
            <select id="job-mode" value={workMode} onChange={(e) => setWorkMode(e.target.value as WorkMode)} className={inputClass}>
              {WORK_MODES.map((m) => (
                <option key={m} value={m}>{WORK_MODE_LABELS[m]}</option>
              ))}
            </select>
          </Field>
          <Field label="Status" htmlFor="job-status" error={err("status")}>
            <select id="job-status" value={status} onChange={(e) => setStatus(e.target.value as JobStatus)} className={inputClass}>
              {JOB_STATUSES.map((s) => (
                <option key={s} value={s}>{JOB_STATUS_LABELS[s]}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Salary min" htmlFor="job-salary-min" error={err("salary_min")}>
            <input id="job-salary-min" type="number" min={0} step={1000} value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Salary max" htmlFor="job-salary-max" error={err("salary_max")}>
            <input id="job-salary-max" type="number" min={0} step={1000} value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Currency" htmlFor="job-currency" error={err("salary_currency")}>
            <input id="job-currency" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className={inputClass} />
          </Field>
        </div>

        <Field label="Summary" htmlFor="job-summary" error={err("summary")} hint="One or two sentences shown on the role page.">
          <textarea id="job-summary" rows={2} maxLength={500} value={summary} onChange={(e) => setSummary(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Description" htmlFor="job-description" error={err("description")}>
          <textarea id="job-description" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Requirements" htmlFor="job-requirements" error={err("requirements")} hint="One requirement per line.">
          <textarea id="job-requirements" rows={4} value={requirements} onChange={(e) => setRequirements(e.target.value)} className={inputClass} />
        </Field>

        <Field
          label="Hiring manager email"
          htmlFor="job-manager"
          error={err("hiring_manager_email")}
          hint="This person sees the role and its shortlisted candidates in their manager workspace. Never shown publicly."
        >
          <input
            id="job-manager"
            type="email"
            placeholder="manager@talentdesk.dev"
            value={managerEmail}
            onChange={(e) => setManagerEmail(e.target.value)}
            className={inputClass}
          />
        </Field>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {job ? "Save changes" : "Create job"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
