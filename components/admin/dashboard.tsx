"use client";

import { Planner } from "./planner";
import { Bell, BarChart3, Briefcase, CalendarCheck, LogOut, UsersRound, type LucideIcon } from "lucide-react";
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
import { ThemeToggle } from "../theme-toggle";
import { Wordmark } from "../site-header";
import { Button, ErrorAlert } from "../ui";
import { ActionRequiredBar } from "./action-bar";
import { AnalyticsPanel } from "./analytics-panel";
import { ApplicantsPipeline } from "./applicants-pipeline";
import { JobsManager } from "./jobs-manager";
import { useAdminFetch } from "./use-admin-fetch";

type Tab = "calendar" | "alerts" | "jobs" | "applicants" | "analytics";

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "jobs", label: "Jobs", icon: Briefcase },
  { id: "applicants", label: "Applicants", icon: UsersRound },
  { id: "calendar", label: "Calendar", icon: CalendarCheck },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];

const GUIDE: Record<Tab, string> = {
  jobs: "Open a role to review its description, pay range and assigned hiring manager.",
  applicants: "Choose Stage board to see applicants by stage. Open a name to review their résumé and interview history.",
  calendar: "Select a day to see interviews in your time zone. Open a booking to review the details.",
  alerts: "Switch between applications awaiting review, manager feedback and offer decisions.",
  analytics: "Check where candidates leave the pipeline. Filter open roles by department to compare hiring progress.",
};

const ACCENTS = {
  navy: { border: "border-t-focus", tile: "bg-info-bg text-link ring-info/25" },
  green: { border: "border-t-success", tile: "bg-success-bg text-success ring-success/25" },
  brass: { border: "border-t-brass", tile: "bg-warning-bg text-warning ring-warning/25" },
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
    <div className={`rounded-lg border border-t-[3px] border-line bg-surface p-4 shadow-card ${tone.border}`}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-muted">{label}</span>
        <span className={`flex size-8 items-center justify-center rounded-lg ring-1 ring-inset ${tone.tile}`}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-3 font-mono text-3xl font-medium tracking-tight text-ink tabular-nums">{value ?? "–"}</p>
    </div>
  );
}

export function AdminDashboard({ staffName }: { staffName: string }) {
  const router = useRouter();
  const adminFetch = useAdminFetch();

  const [tour, setTour] = useState<number | null>(null);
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

  function visit(step: number) {
    setTour(step);
    setQueue(null);
    setTab(TABS[step].id);
  }

  function selectTab(next: Tab) {
    setTour(null);
    setQueue(null);
    setTab(next);
    void loadStats();
  }

  function selectQueue(next: ActionQueue | null) {
    setTour(null);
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
    <div className="min-h-screen bg-canvas md:flex">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex h-14 items-center justify-between px-4 md:h-16">
          <Link href="/" aria-label="TalentDesk home" className="text-ink">
            <Wordmark />
          </Link>
          <Button variant="ghost" size="sm" onClick={logout} loading={loggingOut} className="md:hidden">
            {!loggingOut && <LogOut className="size-4" aria-hidden />}
            Logout
          </Button>
        </div>

        <div className="mb-3 flex items-center justify-between px-4 md:hidden">
          <span className="text-xs text-muted">Appearance</span>
          <ThemeToggle />
        </div>
        <nav aria-label="Admin sections" className="grid grid-cols-3 gap-1 px-3 pb-2 md:flex md:flex-1 md:flex-col md:pb-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs md:flex-row md:gap-2 md:px-3 md:text-sm font-medium transition-colors md:flex-none md:justify-start ${
                tab === id
                  ? "bg-cta text-on-cta shadow-card"
                  : "text-muted hover:bg-alt hover:text-ink"
              }`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </nav>

        <div className="hidden space-y-3 border-t border-line p-3 md:block">
          <ThemeToggle />
          <Button variant="secondary" onClick={logout} loading={loggingOut} className="w-full">
            {!loggingOut && <LogOut className="size-4" aria-hidden />}
            Logout
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:py-8">
        <div className="mx-auto max-w-6xl">
          <header className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line px-5 py-6 text-white shadow-card sm:px-8" style={{backgroundColor:"var(--midnight-navy)"}}>
            <div>
              <p className="mb-2 font-mono text-xs uppercase tracking-widest text-champagne">TalentDesk / {TABS.find((item) => item.id === tab)?.label}</p>
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">Recruiter dashboard</h1>
              <p className="mt-2 break-all text-sm text-white/80">Signed in as {staffName}</p>
            </div>
            <button className="rounded-full bg-champagne px-5 py-3 text-sm font-semibold text-[#0b1f3f] hover:bg-white"
              aria-expanded={tour !== null} onClick={() => tour === null ? visit(0) : setTour(null)}>
              {tour === null ? "Take a tour" : "Close tour"}
            </button>
          </header>
          {tour !== null && (
            <section aria-label="Recruiter tour" className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5 text-ink"
              onKeyDown={(e) => { if (e.key === "Escape") setTour(null); }}>
              <div aria-live="polite" aria-atomic="true" className="max-w-xl">
                <h2 className="font-semibold">{tour + 1} of {TABS.length} · {TABS[tour].label}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{GUIDE[tab]}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" disabled={tour === 0} onClick={() => visit(tour - 1)}>Back</Button>
                <Button onClick={() => tour + 1 === TABS.length ? setTour(null) : visit(tour + 1)}>
                  {tour + 1 === TABS.length ? "Finish tour" : "Next step"}
                </Button>
              </div>
            </section>
          )}

          {logoutError && (
            <div className="mt-4">
              <ErrorAlert message={`Couldn't log out: ${logoutError}`} />
            </div>
          )}

          <ActionRequiredBar counts={actionCounts} active={queue} onSelect={selectQueue} />

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <MetricCard label="Open roles" value={openRoles} icon={Briefcase} accent="navy" />
            <MetricCard label="Total applicants" value={totalApplicants} icon={UsersRound} accent="green" />
            <MetricCard label="Interviews scheduled" value={interviews} icon={CalendarCheck} accent="brass" />
          </div>

          <div className="mt-8">
            {tab === "jobs" ? (
              <JobsManager jobs={jobs} error={jobsError} onRetry={loadJobs} onJobSaved={upsertJob} />
            ) : tab === "applicants" ? (
              <ApplicantsPipeline jobs={jobs} queue={queue} onQueueChange={setQueue} onStatusChanged={loadStats} />
            ) : (
              tab === "analytics" ? <AnalyticsPanel /> :
                <Planner key={tab} alerts={tab === "alerts"} jobs={jobs} onChange={loadStats} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
