"use client";

import { ArrowRight, Banknote, Briefcase, MapPin, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  apiFetch,
  EMPLOYMENT_LABELS,
  errorMessage,
  formatSalary,
  WORK_MODE_LABELS,
} from "@/lib/client";
import type { JobsResponse } from "@/lib/types";
import type { Job } from "@/lib/types";
import { Button, Chip, DepartmentPill, EmptyState, ErrorAlert, inputClass, Spinner } from "./ui";

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function JobCard({ job }: { job: Job }) {
  const salary = formatSalary(job);
  return (
    <li>
      <Link
        href={`/jobs/${job.id}`}
        className="group flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-lg hover:shadow-indigo-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <DepartmentPill>{job.department}</DepartmentPill>
            <span className="text-xs font-medium text-slate-500">{EMPLOYMENT_LABELS[job.employment_type]}</span>
          </div>
          <h3 className="mt-2 truncate text-lg font-semibold tracking-tight text-slate-950 group-hover:text-indigo-700">
            {job.title}
          </h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Chip icon={MapPin}>
              {job.location} · {WORK_MODE_LABELS[job.work_mode]}
            </Chip>
            {salary && <Chip icon={Banknote}>{salary}</Chip>}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-indigo-700">
          View role
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

export function CareersBoard() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");

  const load = useCallback(async () => {
    setError(null);
    setJobs(null);
    try {
      const res = await apiFetch<JobsResponse>("/api/jobs");
      setJobs(res.data);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void load();
  }, [load]);

  const departments = useMemo(() => unique((jobs ?? []).map((j) => j.department)), [jobs]);
  const locations = useMemo(() => unique((jobs ?? []).map((j) => j.location)), [jobs]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (jobs ?? []).filter(
      (j) =>
        (!department || j.department === department) &&
        (!location || j.location === location) &&
        (!term || `${j.title} ${j.department} ${j.summary}`.toLowerCase().includes(term)),
    );
  }, [jobs, query, department, location]);

  const filtering = Boolean(query || department || location);

  return (
    <section aria-labelledby="open-roles" className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h2 id="open-roles" className="sr-only">
        Open roles
      </h2>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search roles"
            aria-label="Search roles"
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          aria-label="Filter by department"
          className={inputClass}
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          aria-label="Filter by location"
          className={inputClass}
        >
          <option value="">All locations</option>
          {locations.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </div>

      <div className="mt-6">
        {error ? (
          <ErrorAlert message={error} onRetry={load} />
        ) : jobs === null ? (
          <Spinner label="Loading open roles" />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={filtering ? SearchX : Briefcase}
            title={filtering ? "No roles match your filters" : "No open roles right now"}
            hint={
              filtering
                ? "Try a different department or location."
                : "We're not hiring at the moment. Check back soon."
            }
            action={
              filtering && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setDepartment("");
                    setLocation("");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-500" aria-live="polite">
              {visible.length} open {visible.length === 1 ? "role" : "roles"}
            </p>
            <ul className="space-y-3">
              {visible.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
