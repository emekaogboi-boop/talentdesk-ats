"use client";

import { ArrowRight, Briefcase, SearchX, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  apiFetch,
  EMPLOYMENT_LABELS,
  errorMessage,
  formatSalary,
  isFeaturedRole,
  WORK_MODE_LABELS,
} from "@/lib/client";
import {
  EMPLOYMENT_TYPES,
  WORK_MODES,
  type EmploymentType,
  type Job,
  type JobsResponse,
  type WorkMode,
} from "@/lib/types";
import { EMPTY_FILTERS, filterJobs, hasActiveFilters, useCareersSearch, type JobFilters } from "./careers-search";
import { Button, Diamond, EmptyState, ErrorAlert, Spinner } from "./ui";

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function JobCard({ job }: { job: Job }) {
  const salary = formatSalary(job);
  const featured = isFeaturedRole(job);
  return (
    <li>
      <Link
        href={`/jobs/${job.id}`}
        className={`group relative flex flex-col gap-4 overflow-hidden rounded-lg border border-line bg-surface p-5 pl-6 shadow-card transition-all duration-200 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between ${
          featured ? "border-t-[3px] border-t-brass" : ""
        }`}
      >
        <span
          className="absolute inset-y-0 left-0 w-[3px] -translate-x-full bg-cta transition-transform duration-200 group-hover:translate-x-0 group-focus-visible:translate-x-0 motion-reduce:transition-none"
          aria-hidden
        />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] font-medium uppercase tracking-widest text-muted">
            <span>{job.department}</span>
            <Diamond />
            <span>{EMPLOYMENT_LABELS[job.employment_type]}</span>
            {featured && (
              <>
                <Diamond />
                <span className="text-brass-text">New</span>
              </>
            )}
          </p>
          <h3 className="mt-2 truncate font-display text-xl font-medium tracking-tight text-ink">{job.title}</h3>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
            <span>{job.location}</span>
            <Diamond />
            <span>{WORK_MODE_LABELS[job.work_mode]}</span>
            {salary && (
              <>
                <Diamond />
                <span className="font-mono text-[13px] font-medium tabular-nums text-brass-text">{salary}</span>
              </>
            )}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-link">
          View role
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function FilterGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: { value: string; label: string; count: number }[];
  selected: readonly string[];
  onToggle: (value: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <legend className="mb-2 font-mono text-[11px] font-medium uppercase tracking-widest text-muted">{title}</legend>
      <ul className="space-y-1.5">
        {options.map((option) => (
          <li key={option.value}>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                className="capitol-check"
                checked={selected.includes(option.value)}
                onChange={() => onToggle(option.value)}
              />
              <span className="flex-1">{option.label}</span>
              <span className="font-mono text-xs tabular-nums text-fog">{option.count}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function ActivePills({ filters, onChange, onClear }: { filters: JobFilters; onChange: (patch: Partial<JobFilters>) => void; onClear: () => void }) {
  const pills: { key: string; label: string; remove: () => void }[] = [];
  if (filters.query) pills.push({ key: "q", label: `Role: ${filters.query}`, remove: () => onChange({ query: "" }) });
  if (filters.place) pills.push({ key: "p", label: `Location: ${filters.place}`, remove: () => onChange({ place: "" }) });
  for (const d of filters.departments) {
    pills.push({ key: `d-${d}`, label: d, remove: () => onChange({ departments: filters.departments.filter((x) => x !== d) }) });
  }
  for (const m of filters.workModes) {
    pills.push({ key: `m-${m}`, label: WORK_MODE_LABELS[m], remove: () => onChange({ workModes: filters.workModes.filter((x) => x !== m) }) });
  }
  for (const t of filters.employmentTypes) {
    pills.push({
      key: `t-${t}`,
      label: EMPLOYMENT_LABELS[t],
      remove: () => onChange({ employmentTypes: filters.employmentTypes.filter((x) => x !== t) }),
    });
  }
  if (pills.length === 0) return null;

  return (
    <ul className="mb-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
      {pills.map((pill) => (
        <li key={pill.key}>
          <button
            type="button"
            onClick={pill.remove}
            aria-label={`Remove filter ${pill.label}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-strong px-3 py-1 text-xs font-medium text-on-strong transition-opacity hover:opacity-85"
          >
            {pill.label}
            <X className="size-3" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button type="button" onClick={onClear} className="px-1 text-xs font-semibold text-cta underline-offset-2 hover:underline">
          Clear all
        </button>
      </li>
    </ul>
  );
}

export function CareersBoard() {
  const { filters, update, clear } = useCareersSearch();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const visible = useMemo(() => filterJobs(jobs ?? [], filters), [jobs, filters]);

  const departmentOptions = useMemo(
    () =>
      unique((jobs ?? []).map((j) => j.department)).map((d) => ({
        value: d,
        label: d,
        count: (jobs ?? []).filter((j) => j.department === d).length,
      })),
    [jobs],
  );
  const workModeOptions = useMemo(
    () =>
      WORK_MODES.map((m) => ({ value: m, label: WORK_MODE_LABELS[m], count: (jobs ?? []).filter((j) => j.work_mode === m).length })).filter(
        (o) => o.count > 0,
      ),
    [jobs],
  );
  const employmentOptions = useMemo(
    () =>
      EMPLOYMENT_TYPES.map((t) => ({
        value: t,
        label: EMPLOYMENT_LABELS[t],
        count: (jobs ?? []).filter((j) => j.employment_type === t).length,
      })).filter((o) => o.count > 0),
    [jobs],
  );

  const filtering = hasActiveFilters(filters);

  return (
    <section aria-labelledby="open-roles" className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-brass-text">Open positions</p>
          <h2 id="open-roles" className="mt-1 font-display text-3xl font-medium tracking-tight text-ink">
            {jobs === null ? "Finding roles" : `${visible.length} open ${visible.length === 1 ? "role" : "roles"}`}
          </h2>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Filters" className="self-start rounded-lg border border-line bg-alt p-4 lg:sticky lg:top-20">
          <div className="space-y-4">
            {jobs === null && !error ? (
              <div className="space-y-3" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-4 w-full" />
                ))}
              </div>
            ) : (
              <>
                <FilterGroup
                  title="Department"
                  options={departmentOptions}
                  selected={filters.departments}
                  onToggle={(v) => update({ departments: toggle(filters.departments, v) })}
                />
                <FilterGroup
                  title="Work mode"
                  options={workModeOptions}
                  selected={filters.workModes}
                  onToggle={(v) => update({ workModes: toggle<WorkMode>(filters.workModes, v as WorkMode) })}
                />
                <FilterGroup
                  title="Employment type"
                  options={employmentOptions}
                  selected={filters.employmentTypes}
                  onToggle={(v) =>
                    update({ employmentTypes: toggle<EmploymentType>(filters.employmentTypes, v as EmploymentType) })
                  }
                />
                {departmentOptions.length + workModeOptions.length + employmentOptions.length === 0 && (
                  <p className="text-sm text-muted">Filters appear when roles are published.</p>
                )}
              </>
            )}
          </div>
        </aside>

        <div>
          <ActivePills filters={filters} onChange={update} onClear={clear} />
          {error ? (
            <ErrorAlert message={error} onRetry={load} />
          ) : jobs === null ? (
            <Spinner label="Loading open roles" />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={filtering ? SearchX : Briefcase}
              title={filtering ? "No roles match your filters" : "No open roles right now"}
              hint={filtering ? "Try removing a filter or searching for something broader." : "We're not hiring at the moment. Check back soon."}
              action={
                filtering && (
                  <Button variant="secondary" onClick={() => update(EMPTY_FILTERS)}>
                    Clear all filters
                  </Button>
                )
              }
            />
          ) : (
            <>
              <p className="sr-only" aria-live="polite">
                {visible.length} {visible.length === 1 ? "role" : "roles"} found
              </p>
              <ul className="space-y-3">
                {visible.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
