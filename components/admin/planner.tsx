"use client";

import { useEffect, useState } from "react";
import { ACTION_QUEUE_LABELS, errorMessage } from "@/lib/client";
import { ACTION_QUEUES, type ApplicationsResponse, type ApplicationWithJob, type StaffJob } from "@/lib/types";
import { CandidateDrawer } from "./candidate-drawer";
import { useAdminFetch } from "./use-admin-fetch";

function day(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
}

type Props = { alerts: boolean; jobs: StaffJob[] | null; onChange: () => void };

export function Planner({ alerts, jobs, onChange }: Props) {
  const fetchAdmin = useAdminFetch();
  const [date, setDate] = useState(() => new Date());
  const [queue, setQueue] = useState<(typeof ACTION_QUEUES)[number]>("review");
  const [detail, setDetail] = useState<ApplicationWithJob | null>(null);
  const [items, setItems] = useState<ApplicationWithJob[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  function refresh() {
    setItems(null);
    setError("");
    setRevision((n) => n + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const all: ApplicationWithJob[] = [];
      const filter = alerts ? "queue=" + queue : "status=interview_scheduled";
      for (let page = 1; ; page++) {
        const result = await fetchAdmin<ApplicationsResponse>(
          "/api/applications?" + filter + "&page_size=100&page=" + page, { signal: controller.signal });
        all.push(...result.data);
        if (!result.data.length || all.length >= result.total) break;
      }
      if (!controller.signal.aborted) setItems([...new Map(all.map((row) => [row.id, row])).values()]);
    }
    load().catch((e) => { if (!controller.signal.aborted) setError(errorMessage(e)); });
    return () => controller.abort();
  }, [alerts, queue, fetchAdmin, revision]);

  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const count = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const days = new Map<string, ApplicationWithJob[]>();
  for (const item of items ?? []) {
    const key = item.interview_at ? day(new Date(item.interview_at)) : "unscheduled";
    if (!days.has(key)) days.set(key, []);
    days.get(key)?.push(item);
  }
  const visible = alerts ? items ?? [] : [...(days.get(day(date)) ?? [])]
    .sort((a,b) => Date.parse(a.interview_at!) - Date.parse(b.interview_at!));
  const control = "rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-focus";
  return (
    <section className="space-y-4 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">{alerts ? "Notification centre" : "Interview calendar"}</h2>
        <button className={control} onClick={refresh}>Refresh</button>
      </div>
      {alerts ? (
        <div className="flex flex-wrap gap-2">
          {ACTION_QUEUES.map((id) => (
            <button key={id} className={control + (queue === id ? " ring-2 ring-focus" : "")}
              aria-pressed={queue === id} onClick={() => { setQueue(id); refresh(); }}>{ACTION_QUEUE_LABELS[id]}</button>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-surface p-3 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <button className={control} aria-label="Previous month" onClick={() => setDate(new Date(date.getFullYear(),date.getMonth()-1,1))}>←</button>
            <strong>{date.toLocaleDateString("en-US",{month:"long", year:"numeric"})}</strong>
            <button className={control} onClick={() => setDate(new Date())}>Today</button>
            <button className={control} aria-label="Next month" onClick={() => setDate(new Date(date.getFullYear(),date.getMonth()+1,1))}>→</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {["Su","Mo","Tu","We","Th","Fr","Sa"].map((name) => <span key={name} className="text-muted">{name}</span>)}
            {Array.from({length:count}, (_,i) => {
              const value = new Date(date.getFullYear(),date.getMonth(),i+1);
              const total = days.get(day(value))?.length ?? 0;
              const selected = date.getDate() === i+1;
              return <button key={i} style={i === 0 ? {gridColumnStart:start.getDay()+1} : undefined}
                aria-pressed={selected} aria-label={value.toDateString() + ", " + total + " interviews"}
                className={"min-h-14 rounded-lg border border-line hover:border-focus " + (selected ? "bg-cta text-on-cta" : "bg-alt")}
                onClick={() => setDate(value)}>{i+1}{total > 0 && <b className="block">● {total}</b>}</button>;
            })}
          </div>
          <p className="mt-3 text-xs text-muted">{date.toDateString()} · Times in {Intl.DateTimeFormat().resolvedOptions().timeZone}. Select a candidate to edit a booking.</p>
        </div>
      )}
      {error ? <p role="alert">{error}</p> : !items ? <p>Loading…</p> : (
        <div className="space-y-2">
          {!visible.length && <p className="text-sm text-muted">{alerts ? "No pending actions in this queue." : "No interviews on this day."}</p>}
          {[...visible, ...(alerts ? [] : days.get("unscheduled") ?? [])].map((item) => (
            <button key={item.id} className={control + " flex w-full flex-wrap justify-between gap-2 text-left"} onClick={() => setDetail(item)}>
              <span><strong>{item.full_name}</strong> · {item.job.title}</span>
              <span className="text-muted">{alerts ? "Review →" : item.interview_at ? new Date(item.interview_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}) : "Needs a time"}</span>
            </button>
          ))}
        </div>
      )}
      {detail && <CandidateDrawer applicationId={detail.id} defaultInterviewer={jobs?.find((job) => job.id === detail.job_id)?.hiring_manager_email}
        onClose={() => setDetail(null)} onChanged={() => { refresh(); onChange(); }} />}
    </section>
  );
}
