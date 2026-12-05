"use client";

import { ArrowLeft, Check, CheckCircle2, Link2, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  apiFetch,
  ClientApiError,
  EMPLOYMENT_LABELS,
  errorMessage,
  formatSalary,
  WORK_MODE_LABELS,
} from "@/lib/client";
import type { Job, JobResponse } from "@/lib/types";
import { ApplicationStepper } from "./application-stepper";
import { Hero } from "./hero";
import { Diamond, EmptyState, ErrorAlert, Skeleton, buttonClass } from "./ui";

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API needs a secure context; fall back to a temporary textarea.
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const done = document.execCommand("copy");
      area.remove();
      if (!done) return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
      >
        {copied ? <Check className="size-3.5 text-champagne" aria-hidden /> : <Link2 className="size-3.5" aria-hidden />}
        {copied ? "Copied!" : "Copy link"}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Link copied to clipboard" : ""}
      </span>
    </>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-brass-text">{children}</h2>
  );
}

function BackLink({ onDark = false }: { onDark?: boolean }) {
  return (
    <Link
      href="/"
      className={`mb-6 inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
        onDark ? "text-white/75 hover:text-white" : "text-muted hover:text-link"
      }`}
    >
      <ArrowLeft className="size-4" aria-hidden />
      Back to all roles
    </Link>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">{children}</div>;
}

function DetailSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading role</span>
      <div className="hero-bg">
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-16 sm:px-6">
          <Skeleton className="h-3 w-32 opacity-30" />
          <Skeleton className="h-10 w-2/3 opacity-30" />
          <Skeleton className="h-4 w-1/2 opacity-30" />
        </div>
      </div>
      <Shell>
        <div className="space-y-4 rounded-lg border border-line bg-surface p-8 shadow-card">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </Shell>
    </div>
  );
}

export function JobDetail({ id }: { id: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setNotFound(false);
    setJob(null);
    try {
      const res = await apiFetch<JobResponse>(`/api/jobs/${encodeURIComponent(id)}`);
      setJob(res.data);
    } catch (e) {
      if (e instanceof ClientApiError && e.status === 404) setNotFound(true);
      else setError(errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void load();
  }, [load]);

  if (error) {
    return (
      <Shell>
        <BackLink />
        <ErrorAlert message={error} onRetry={load} />
      </Shell>
    );
  }
  if (notFound) {
    return (
      <Shell>
        <BackLink />
        <EmptyState
          icon={SearchX}
          title="This role isn't available"
          hint="It may have been filled or closed."
          action={
            <Link href="/" className={buttonClass()}>
              See open roles
            </Link>
          }
        />
      </Shell>
    );
  }
  if (!job) return <DetailSkeleton />;

  const salary = formatSalary(job);

  return (
    <>
      <Hero>
        <nav aria-label="Breadcrumb">
          <BackLink onDark />
        </nav>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-champagne">
          <span className="sr-only">Department: </span>
          <span>{job.department}</span>
          <span className="text-brass">
            <Diamond />
          </span>
          <span className="sr-only">Employment type: </span>
          <span>{EMPLOYMENT_LABELS[job.employment_type]}</span>
        </p>
        <h1 className="mt-4 max-w-3xl font-display text-4xl font-medium leading-tight tracking-tight text-white sm:text-5xl">
          {job.title}
        </h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/80">
          <span>
            <span className="sr-only">Location: </span>
            {job.location}
          </span>
          <Diamond />
          <span>{WORK_MODE_LABELS[job.work_mode]}</span>
          {salary && (
            <>
              <Diamond />
              <span className="font-mono tabular-nums text-champagne">
                <span className="sr-only">Salary range: </span>
                {salary}
              </span>
            </>
          )}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <a
            href="#apply"
            className="inline-flex items-center rounded-lg bg-burgundy px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-colors hover:bg-oxblood focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
          >
            Apply now
          </a>
          <CopyLinkButton />
        </div>
      </Hero>
      <Shell>
        <div className="space-y-8">
          <article className="min-w-0 rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
            {job.summary && <p className="font-display text-xl leading-8 text-ink">{job.summary}</p>}
            {job.description && (
              <>
                <div className="mt-8">
                  <SectionLabel>About the role</SectionLabel>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted">{job.description}</p>
              </>
            )}
            {job.requirements.length > 0 && (
              <>
                <div className="mt-8">
                  <SectionLabel>Requirements</SectionLabel>
                </div>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
                  {job.requirements.map((item, index) => (
                    <li key={`${index}-${item}`} className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brass-text" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </article>

          <section
            id="apply"
            aria-labelledby="apply-heading"
            className="mx-auto w-full max-w-2xl scroll-mt-24 rounded-lg border border-line border-t-[3px] border-t-brass bg-surface p-5 shadow-card sm:p-8"
          >
            <h2 id="apply-heading" className="font-display text-2xl font-medium tracking-tight text-ink">
              Apply for this role
            </h2>
            <p className="mb-5 mt-1 text-sm text-muted">Four short steps. We save your progress as you go.</p>
            <ApplicationStepper job={job} />
          </section>
        </div>
      </Shell>
    </>
  );
}
