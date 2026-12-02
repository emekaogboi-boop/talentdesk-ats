"use client";

import { BellRing, FileInput, HandCoins, MessageSquareQuote, type LucideIcon } from "lucide-react";
import { ACTION_QUEUE_LABELS } from "@/lib/client";
import { ACTION_QUEUES, type ActionCounts, type ActionQueue } from "@/lib/types";

const QUEUE_STYLES: Record<ActionQueue, { icon: LucideIcon; idle: string; active: string; count: string }> = {
  review: {
    icon: FileInput,
    idle: "border-sky-200 bg-sky-50/60 hover:bg-sky-50",
    active: "border-sky-500 bg-sky-50 ring-2 ring-sky-500/30",
    count: "text-sky-700",
  },
  feedback: {
    icon: MessageSquareQuote,
    idle: "border-amber-200 bg-amber-50/60 hover:bg-amber-50",
    active: "border-amber-500 bg-amber-50 ring-2 ring-amber-500/30",
    count: "text-amber-700",
  },
  offers: {
    icon: HandCoins,
    idle: "border-violet-200 bg-violet-50/60 hover:bg-violet-50",
    active: "border-violet-500 bg-violet-50 ring-2 ring-violet-500/30",
    count: "text-violet-700",
  },
};

interface Props {
  counts: ActionCounts | null;
  active: ActionQueue | null;
  onSelect: (queue: ActionQueue | null) => void;
}

// Priority bar at the top of the recruiter dashboard. Each card filters the applicant list to that queue.
export function ActionRequiredBar({ counts, active, onSelect }: Props) {
  return (
    <section aria-labelledby="action-required-heading" className="mt-5">
      <h2 id="action-required-heading" className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <BellRing className="size-4 text-rose-500" aria-hidden />
        Action Required
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {ACTION_QUEUES.map((queue) => {
          const { icon: Icon, idle, active: activeStyle, count } = QUEUE_STYLES[queue];
          const selected = active === queue;
          const value = counts?.[queue];
          return (
            <button
              key={queue}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : queue)}
              className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                selected ? activeStyle : idle
              }`}
            >
              <span className={`text-3xl font-semibold tabular-nums ${count}`}>{value ?? "–"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{ACTION_QUEUE_LABELS[queue]}</span>
                <span className="block text-xs text-slate-500">{selected ? "Showing now · click to clear" : "Click to filter"}</span>
              </span>
              <Icon className="size-5 shrink-0 text-slate-400" aria-hidden />
            </button>
          );
        })}
      </div>
    </section>
  );
}
