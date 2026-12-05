"use client";

import { BellRing, FileInput, HandCoins, MessageSquareQuote, type LucideIcon } from "lucide-react";
import { ACTION_QUEUE_LABELS } from "@/lib/client";
import { ACTION_QUEUES, type ActionCounts, type ActionQueue } from "@/lib/types";

const QUEUE_STYLES: Record<ActionQueue, { icon: LucideIcon; idle: string; active: string; count: string }> = {
  review: {
    icon: FileInput,
    idle: "border-line bg-info-bg/60 hover:bg-info-bg",
    active: "border-focus bg-info-bg ring-2 ring-focus/30",
    count: "text-info",
  },
  feedback: {
    icon: MessageSquareQuote,
    idle: "border-warning/40 bg-warning-bg/60 hover:bg-warning-bg",
    active: "border-warning/40 bg-warning-bg ring-2 ring-warning/25",
    count: "text-warning",
  },
  offers: {
    icon: HandCoins,
    idle: "border-line bg-info-bg/60 hover:bg-info-bg",
    active: "border-focus bg-info-bg ring-2 ring-focus/30",
    count: "text-link",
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
      <h2 id="action-required-heading" className="mb-2 flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-widest text-ink">
        <BellRing className="size-4 text-error" aria-hidden />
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
              className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                selected ? activeStyle : idle
              }`}
            >
              <span className={`font-mono text-3xl font-medium tabular-nums ${count}`}>{value ?? "–"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{ACTION_QUEUE_LABELS[queue]}</span>
                <span className="block text-xs text-muted">{selected ? "Showing now · click to clear" : "Click to filter"}</span>
              </span>
              <Icon className="size-5 shrink-0 text-fog" aria-hidden />
            </button>
          );
        })}
      </div>
    </section>
  );
}
