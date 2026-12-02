"use client";

import { Briefcase, ClipboardCheck, ExternalLink, FileText, ListChecks, LogOut, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, APPLICATION_STATUS_LABELS, errorMessage, formatDate, WORK_MODE_LABELS } from "@/lib/client";
import { INTERVIEW_QUESTIONS } from "@/lib/interview-questions";
import {
  SCORECARD_CRITERIA,
  type ManagerCandidate,
  type ManagerWorkspaceData,
  type ManagerWorkspaceResponse,
  type Scorecard,
} from "@/lib/types";
import { useAdminFetch } from "../admin/use-admin-fetch";
import { Badge, Button, Drawer, EmptyState, ErrorAlert, Spinner } from "../ui";
import { ScorecardForm } from "./scorecard-form";

function InterviewQuestions() {
  return (
    <div className="space-y-4">
      {SCORECARD_CRITERIA.map(({ key, label }) => (
        <div key={key}>
          <h4 className="text-sm font-medium text-slate-800">{label}</h4>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-600">
            {INTERVIEW_QUESTIONS[key].map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function ExternalLinkPill({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-100"
    >
      {label}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

function CandidateDetails({ candidate }: { candidate: ManagerCandidate }) {
  const rows = (
    [
      ["Location", candidate.location],
      ["Available", candidate.availability],
      ["Skills", candidate.skills_summary],
      ["Cover note", candidate.cover_letter],
    ] as const
  ).filter(([, value]) => value);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {candidate.has_resume && (
          <ExternalLinkPill href={`/api/applications/${candidate.id}/resume`} label={candidate.resume_filename ?? "Resume"} />
        )}
        {candidate.linkedin_url && <ExternalLinkPill href={candidate.linkedin_url} label="LinkedIn" />}
        {candidate.github_url && <ExternalLinkPill href={candidate.github_url} label="GitHub / Portfolio" />}
      </div>
      {rows.length > 0 && (
        <dl className="space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="whitespace-pre-line break-words text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function ManagerWorkspace({ managerName }: { managerName: string }) {
  const router = useRouter();
  const adminFetch = useAdminFetch();

  const [data, setData] = useState<ManagerWorkspaceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<ManagerWorkspaceResponse>("/api/manager");
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [adminFetch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void load();
  }, [load]);

  function scorecardSaved(card: Scorecard) {
    setData((current) =>
      current
        ? {
            ...current,
            candidates: current.candidates.map((c) => (c.id === card.application_id ? { ...c, my_scorecard: card } : c)),
          }
        : current,
    );
  }

  async function logout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (e) {
      setLogoutError(errorMessage(e));
      setLoggingOut(false);
    }
  }

  const candidates = data?.candidates.filter((c) => !roleFilter || c.job_id === roleFilter) ?? [];
  const open = data?.candidates.find((c) => c.id === openId) ?? null;
  const awaiting = data?.candidates.filter((c) => !c.my_scorecard).length ?? 0;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-sm">
              <Users className="size-4" aria-hidden />
            </span>
            TalentDesk
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:inline">Signed in as {managerName}</span>
            <Button variant="secondary" size="sm" onClick={logout} loading={loggingOut}>
              {!loggingOut && <LogOut className="size-4" aria-hidden />}
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 md:py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Hiring manager workspace</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review candidates your recruiter has shortlisted for your roles and submit a structured scorecard.
        </p>

        {logoutError && (
          <div className="mt-4">
            <ErrorAlert message={`Couldn't log out: ${logoutError}`} />
          </div>
        )}

        {error && !data ? (
          <div className="mt-6">
            <ErrorAlert message={error} onRetry={() => void load()} />
          </div>
        ) : !data ? (
          <Spinner label="Loading your workspace" />
        ) : (
          <div className="mt-6 space-y-8">
            <section aria-labelledby="roles-heading">
              <h2 id="roles-heading" className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Briefcase className="size-5 text-indigo-600" aria-hidden />
                Your open roles
              </h2>
              {data.roles.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="No roles assigned yet"
                  hint="When a recruiter assigns you to an open role, it shows up here."
                />
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {data.roles.map(({ job, candidate_count }) => {
                    const selected = roleFilter === job.id;
                    return (
                      <li key={job.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setRoleFilter(selected ? null : job.id)}
                          className={`h-full w-full rounded-xl border bg-white p-4 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                            selected ? "border-indigo-500 ring-2 ring-indigo-500/30" : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-medium text-slate-900">{job.title}</h3>
                            <Badge value="open" label="Open" />
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
                            <span>{job.department}</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3.5" aria-hidden />
                              {job.location} · {WORK_MODE_LABELS[job.work_mode]}
                            </span>
                          </p>
                          <p className="mt-3 text-sm font-medium text-indigo-700">
                            {candidate_count} {candidate_count === 1 ? "candidate" : "candidates"} to review
                            <span className="ml-1 font-normal text-slate-400">
                              · {selected ? "click to show all" : "click to filter"}
                            </span>
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section aria-labelledby="candidates-heading">
              <h2 id="candidates-heading" className="mb-1 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <ClipboardCheck className="size-5 text-indigo-600" aria-hidden />
                Shortlisted candidates
              </h2>
              <p className="mb-3 text-sm text-slate-500">
                {awaiting > 0 ? `${awaiting} waiting for your scorecard.` : "You're all caught up."}
              </p>
              {candidates.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No candidates to review"
                  hint="Candidates appear here once your recruiter shortlists them or asks for your review."
                />
              ) : (
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  {candidates.map((candidate) => (
                    <li key={candidate.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium text-slate-900">{candidate.full_name}</h3>
                          <Badge value={candidate.status} label={APPLICATION_STATUS_LABELS[candidate.status]} />
                        </div>
                        <p className="mt-0.5 text-sm text-slate-500">
                          {candidate.job_title} · Applied {formatDate(candidate.applied_at)}
                        </p>
                        {candidate.skills_summary && (
                          <p className="mt-1 line-clamp-1 text-sm text-slate-600">{candidate.skills_summary}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {candidate.my_scorecard ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <ClipboardCheck className="size-3.5" aria-hidden />
                            Scorecard submitted
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-amber-700">Awaiting your scorecard</span>
                        )}
                        <Button
                          size="sm"
                          variant={candidate.my_scorecard ? "secondary" : "primary"}
                          onClick={() => setOpenId(candidate.id)}
                          aria-label={`${candidate.my_scorecard ? "Review" : "Score"} ${candidate.full_name}`}
                        >
                          <FileText className="size-3.5" aria-hidden />
                          {candidate.my_scorecard ? "View / edit" : "Score candidate"}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="questions-heading">
              <h2 id="questions-heading" className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <ListChecks className="size-5 text-indigo-600" aria-hidden />
                Standardized interview questions
              </h2>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="mb-4 text-sm text-slate-500">
                  Ask every candidate the same questions so scores are comparable. Each group feeds one scorecard rating.
                </p>
                <InterviewQuestions />
              </div>
            </section>
          </div>
        )}
      </main>

      {open && (
        <Drawer title={open.full_name} subtitle={`${open.job_title} · ${APPLICATION_STATUS_LABELS[open.status]}`} onClose={() => setOpenId(null)}>
          <div className="space-y-6">
            <CandidateDetails candidate={open} />

            <section className="border-t border-slate-200 pt-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Interview questions</h3>
              <InterviewQuestions />
            </section>

            <section className="border-t border-slate-200 pt-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Structured scorecard</h3>
              {open.my_scorecard && (
                <p className="mb-4 text-xs text-slate-500">
                  Submitted {formatDate(open.my_scorecard.updated_at)}. Change anything below and update it.
                </p>
              )}
              <ScorecardForm
                key={open.id}
                applicationId={open.id}
                candidateName={open.full_name}
                existing={open.my_scorecard}
                onSaved={scorecardSaved}
              />
            </section>
          </div>
        </Drawer>
      )}
    </div>
  );
}
