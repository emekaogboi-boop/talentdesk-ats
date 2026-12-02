"use client";

import { ArrowLeft, Banknote, Briefcase, Building2, CheckCircle2, Check, Link2, MapPin, SearchX } from "lucide-react";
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
import { EmptyState, ErrorAlert, Spinner, buttonClass } from "./ui";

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
        className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {copied ? <Check className="size-3.5 text-emerald-300" aria-hidden /> : <Link2 className="size-3.5" aria-hidden />}
        {copied ? "Copied!" : "Copy link"}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Link copied to clipboard" : ""}
      </span>
    </>
  );
}

const PILL_CLASS =
  "inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-100";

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

  const backLink = (tone: "light" | "dark") => (
    <Link
      href="/"
      className={`mb-6 inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
        tone === "dark" ? "text-slate-300 hover:text-white" : "text-slate-600 hover:text-indigo-700"
      }`}
    >
      <ArrowLeft className="size-4" aria-hidden />
      Back to all roles
    </Link>
  );
  const back = backLink("light");
  const shell = (children: ReactNode) => (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">{children}</div>
  );

  if (error) {
    return shell(
      <>
        {back}
        <ErrorAlert message={error} onRetry={load} />
      </>,
    );
  }
  if (notFound) {
    return shell(
      <>
        {back}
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
      </>,
    );
  }
  if (!job) {
    return shell(
      <>
        {back}
        <Spinner label="Loading role" />
      </>,
    );
  }

  const salary = formatSalary(job);

  return (
    <>
      <Hero>
        <nav aria-label="Breadcrumb">{backLink("dark")}</nav>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">{job.title}</h1>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className={`${PILL_CLASS} border-indigo-300/30 bg-indigo-400/10 text-indigo-100`}>
            <Building2 className="size-3.5 text-indigo-300" aria-hidden />
            <span className="sr-only">Department: </span>
            {job.department}
          </span>
          <span className={PILL_CLASS}>
            <MapPin className="size-3.5 text-indigo-300" aria-hidden />
            <span className="sr-only">Location: </span>
            {job.location} · {WORK_MODE_LABELS[job.work_mode]}
          </span>
          <span className={PILL_CLASS}>
            <Briefcase className="size-3.5 text-indigo-300" aria-hidden />
            <span className="sr-only">Employment type: </span>
            {EMPLOYMENT_LABELS[job.employment_type]}
          </span>
          {salary && (
            <span className={PILL_CLASS}>
              <Banknote className="size-3.5 text-indigo-300" aria-hidden />
              <span className="sr-only">Salary range: </span>
              {salary}
            </span>
          )}
          <CopyLinkButton />
          <a
            href="#apply"
            className="inline-flex items-center rounded-md bg-indigo-500 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Apply now
          </a>
        </div>
      </Hero>
      {shell(
        <div className="space-y-8">
          <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            {job.summary && <p className="text-lg leading-8 text-slate-800">{job.summary}</p>}
            {job.description && (
              <>
                <h2 className="mt-8 text-xs font-semibold uppercase tracking-wider text-indigo-700">About the role</h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">{job.description}</p>
              </>
            )}
            {job.requirements.length > 0 && (
              <>
                <h2 className="mt-8 text-xs font-semibold uppercase tracking-wider text-indigo-700">Requirements</h2>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                  {job.requirements.map((item, index) => (
                    <li key={`${index}-${item}`} className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-indigo-500" aria-hidden />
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
            className="mx-auto w-full max-w-2xl scroll-mt-24 rounded-xl border border-t-2 border-slate-200 border-t-indigo-500 bg-white p-5 shadow-sm sm:p-8"
          >
            <h2 id="apply-heading" className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Apply for this role
            </h2>
            <p className="mb-5 mt-1 text-sm text-slate-500">Four short steps. We save your progress as you go.</p>
            <ApplicationStepper job={job} />
          </section>
        </div>,
      )}
    </>
  );
}
