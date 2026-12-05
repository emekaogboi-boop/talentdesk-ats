"use client";

import { useCallback, useEffect, useState } from "react";
import { PIPELINE_STAGES } from "@/lib/analytics";
import { APPLICATION_STATUS_LABELS, errorMessage } from "@/lib/client";
import type { AnalyticsResponse, RecruitmentAnalytics, RoleProgress, StageAnalytics } from "@/lib/types";
import { EmptyState, ErrorAlert, Spinner } from "../ui";
import { useAdminFetch } from "./use-admin-fetch";

function percent(value: number | null): string {
  return value === null ? "–" : `${Math.round(value * 100)}%`;
}

function duration(days: number | null): string {
  if (days === null) return "–";
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} hr`;
  return `${days.toFixed(1)} days`;
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
    >
      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

function FunnelTable({ stages }: { stages: StageAnalytics[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Stage-by-stage conversion and time in stage</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Stage</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Reached</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">In stage now</th>
              <th scope="col" className="w-56 px-4 py-3 font-medium">Conversion to next stage</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Avg. time in stage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {stages.map((row) => (
              <tr key={row.stage}>
                <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {APPLICATION_STATUS_LABELS[row.stage]}
                </th>
                <td className="px-4 py-3 text-right tabular-nums">{row.reached}</td>
                <td className="px-4 py-3 text-right tabular-nums">{row.current}</td>
                <td className="px-4 py-3">
                  {row.conversion_to_next === null ? (
                    <span className="text-slate-400">–</span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Bar value={row.conversion_to_next * 100} label={`${APPLICATION_STATUS_LABELS[row.stage]} conversion`} />
                      <span className="w-10 text-right tabular-nums text-slate-700">{percent(row.conversion_to_next)}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-700">{duration(row.avg_days_in_stage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoleCard({ role }: { role: RoleProgress }) {
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-950">{role.title}</h4>
          <p className="text-xs text-slate-500">
            {role.department}
            {role.days_open !== null && ` · Open ${role.days_open} ${role.days_open === 1 ? "day" : "days"}`}
          </p>
        </div>
        <p className="text-xs text-slate-500">
          Furthest stage:{" "}
          <span className="font-medium text-slate-800">
            {role.furthest_stage ? APPLICATION_STATUS_LABELS[role.furthest_stage] : "None yet"}
          </span>
        </p>
      </div>
      <div className="mt-3">
        <Bar value={role.progress_percent} label={`${role.title} progress`} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
        {[
          ["Applicants", role.total],
          ["Active", role.active],
          ["Interviewing", role.interviewing],
          ["Offers", role.offers],
          ["Hired", role.hired],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 px-2 py-1.5">
            <dt className="text-[11px] text-slate-500">{label}</dt>
            <dd className="text-base font-semibold tabular-nums text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export function AnalyticsPanel() {
  const adminFetch = useAdminFetch();
  const [data, setData] = useState<RecruitmentAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<AnalyticsResponse>("/api/analytics");
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [adminFetch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch when the tab opens
    void load();
  }, [load]);

  if (error) return <ErrorAlert message={error} onRetry={() => void load()} />;
  if (!data) return <Spinner label="Loading analytics" />;
  if (data.total_applications === 0) {
    return <EmptyState title="No data yet" hint="Conversion and timing figures appear once applications come in." />;
  }

  const stages = PIPELINE_STAGES.map((stage) => data.stages.find((s) => s.stage === stage) as StageAnalytics);

  return (
    <section aria-labelledby="analytics-heading" className="space-y-6">
      <h2 id="analytics-heading" className="text-lg font-semibold text-slate-900">
        Recruitment analytics
      </h2>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Applications" value={String(data.total_applications)} />
        <Tile label="Hired" value={String(data.hired)} hint={`${percent(data.overall_conversion)} of all applications`} />
        <Tile label="Rejected" value={String(data.rejected)} />
        <Tile label="Withdrawn" value={String(data.withdrawn)} />
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Pipeline conversion</h3>
        <FunnelTable stages={stages} />
        <p className="mt-2 text-xs text-slate-500">
          Reached counts everyone who was in a stage or got past it. Average time includes candidates still waiting in
          the stage.
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Open role progress</h3>
        {data.roles.length === 0 ? (
          <p className="text-sm text-slate-500">No open roles.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.roles.map((role) => (
              <RoleCard key={role.job_id} role={role} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
