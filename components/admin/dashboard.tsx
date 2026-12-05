"use client";

import { BarChart3, Briefcase, CalendarCheck, LogOut, Users, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client";
import type {
  ActionCounts,
  ActionCountsResponse,
  ActionQueue,
  ApplicationsResponse,
  StaffJob,
  StaffJobsResponse,
} from "@/lib/types";
import { Button, ErrorAlert } from "../ui";
import { ActionRequiredBar } from "./action-bar";
import { AnalyticsPanel } from "./analytics-panel";
import { ApplicantsPipeline } from "./applicants-pipeline";
import { JobsManager } from "./jobs-manager";
import { useAdminFetch } from "./use-admin-fetch";

type Tab = "jobs" | "applicants" | "analytics";

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "jobs", label: "Jobs", icon: Briefcase },
  { id: "applicants", label: "Applicants", icon: UsersRound },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];

const ACCENTS = {
  indigo: { border: "border-t-indigo-500", tile: "bg-indigo-50 text-indigo-600 ring-indigo-600/15" },
  emerald: { border: "border-t-emerald-500", tile: "bg-emerald-50 text-emerald-600 ring-emerald-600/15" },
  violet: { border: "border-t-violet-500", tile: "bg-violet-50 text-violet-600 ring-violet-600/15" },
} as const;

function MetricCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number | null;
  icon: LucideIcon;
  accent: keyof typeof ACCENTS;
}) {
  const tone = ACCENTS[accent];
  return (
    <div className={`rounded-xl border border-t-2 border-slate-200 bg-white p-4 shadow-sm ${tone.border}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-600">{label}</span>
        <span className={`flex size-8 items-center justify-center rounded-lg ring-1 ring-inset ${tone.tile}`}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">{value ?? "–"}</p>
    </div>
  );
}

export function AdminDashboard({ staffName }: { staffName: string }) {
  const router = useRouter();
  const adminFetch = useAdminFetch();

  const [tab, setTab] = useState<Tab>("jobs");
  const [jobs, setJobs] = useState<StaffJob[] | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [totalApplicants, setTotalApplicants] = useState<number | null>(null);
  const [interviews, setInterviews] = useState<number | null>(null);
  const [actionCounts, setActionCounts] = useState<ActionCounts | null>(null);
  const [queue, setQueue] = useState<ActionQueue | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    try {
      const res = await adminFetch<StaffJobsResponse>("/api/jobs?status=all");
      setJobs(res.data);
      setJobsError(null);
    } catch (e) {
      setJobsError(errorMessage(e));
    }
  }, [adminFetch]);

  const loadStats = useCallback(async () => {
    try {
      const [all, interviewing, counts] = await Promise.all([
        adminFetch<ApplicationsResponse>("/api/applications?page_size=1"),
        adminFetch<ApplicationsResponse>("/api/applications?status=interview_scheduled&page_size=1"),
        adminFetch<ActionCountsResponse>("/api/applications/queues"),
      ]);
      setTotalApplicants(all.total);
      setInterviews(interviewing.total);
      setActionCounts(counts.data);
    } catch {
      // The pipeline surfaces its own load errors; keep the last known counts here.
    }
  }, [adminFetch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void loadJobs();
    void loadStats();
  }, [loadJobs, loadStats]);

  function upsertJob(saved: StaffJob) {
    setJobs((current) => {
      if (!current) return [saved];
      return current.some((j) => j.id === saved.id)
        ? current.map((j) => (j.id === saved.id ? saved : j))
        : [saved, ...current];
    });
  }

  function selectTab(next: Tab) {
    setTab(next);
    void loadStats();
  }

  function selectQueue(next: ActionQueue | null) {
    setQueue(next);
    if (next) setTab("applicants");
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

  const openRoles = jobs ? jobs.filter((j) => j.status === "open").length : null;

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="border-b border-slate-200 bg-white md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex h-14 items-center justify-between px-4 md:h-16">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Users className="size-4" aria-hidden />
            </span>
            TalentDesk
          </Link>
          <Button variant="ghost" size="sm" onClick={logout} loading={loggingOut} className="md:hidden">
            {!loggingOut && <LogOut className="size-4" aria-hidden />}
            Logout
          </Button>
        </div>

        <nav aria-label="Admin sections" className="flex gap-1 px-3 pb-2 md:flex-1 md:flex-col md:pb-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors md:flex-none md:justify-start ${
                tab === id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </nav>

        <div className="hidden border-t border-slate-200 p-3 md:block">
          <Button variant="secondary" onClick={logout} loading={loggingOut} className="w-full">
            {!loggingOut && <LogOut className="size-4" aria-hidden />}
            Logout
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:py-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Recruiter dashboard</h1>
            <p className="text-sm text-slate-500">Signed in as {staffName}</p>
          </div>

          {logoutError && (
            <div className="mt-4">
              <ErrorAlert message={`Couldn't log out: ${logoutError}`} />
            </div>
          )}

          <ActionRequiredBar counts={actionCounts} active={queue} onSelect={selectQueue} />

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <MetricCard label="Open roles" value={openRoles} icon={Briefcase} accent="indigo" />
            <MetricCard label="Total applicants" value={totalApplicants} icon={UsersRound} accent="emerald" />
            <MetricCard label="Interviews scheduled" value={interviews} icon={CalendarCheck} accent="violet" />
          </div>

          <div className="mt-8">
            {tab === "jobs" ? (
              <JobsManager jobs={jobs} error={jobsError} onRetry={loadJobs} onJobSaved={upsertJob} />
            ) : tab === "applicants" ? (
              <ApplicantsPipeline jobs={jobs} queue={queue} onQueueChange={setQueue} onStatusChanged={loadStats} />
            ) : (
              <AnalyticsPanel />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
