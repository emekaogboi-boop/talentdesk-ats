"use client";

import { ClipboardList, MessageCircleQuestion, ScanSearch } from "lucide-react";
import type { ReactNode } from "react";
import {
  buildScreeningInsights,
  type RequirementAssessment,
  type RequirementStatus,
  type ScreeningApplication,
  type ScreeningJob,
} from "@/lib/screening-insights";
import { SCORECARD_CRITERIA } from "@/lib/types";
import { Badge } from "./ui";

const STATUS_LABELS: Record<RequirementStatus, string> = {
  matched: "Evidenced",
  partial: "Partly evidenced",
  unverified: "Can't compare",
  missing: "Not found",
};

const CRITERION_LABELS = Object.fromEntries(SCORECARD_CRITERIA.map(({ key, label }) => [key, label]));

function Block({ title, icon: Icon, children }: { title: string; icon: typeof ScanSearch; children: ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-widest text-muted">
        <Icon className="size-3.5 text-brass-text" aria-hidden />
        {title}
      </h4>
      {children}
    </section>
  );
}

function Quote({ field, text, truncated }: { field: string; text: string; truncated: boolean }) {
  return (
    <blockquote className="border-l-2 border-brass pl-3 text-sm text-ink">
      <span className="mr-2 font-mono text-[10px] uppercase tracking-widest text-fog">{field}</span>
      <span>
        &ldquo;{truncated ? "… " : ""}
        {text}
        {truncated ? " …" : ""}&rdquo;
      </span>
    </blockquote>
  );
}

function RequirementRow({ item }: { item: RequirementAssessment }) {
  return (
    <li className="rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium text-ink">{item.requirement}</p>
        <Badge value={item.status} label={STATUS_LABELS[item.status]} />
      </div>
      {(item.matchedTerms.length > 0 || item.missingTerms.length > 0) && (
        <p className="mt-1.5 text-xs text-muted">
          {item.matchedTerms.length > 0 && (
            <>
              <span className="font-medium text-success">Found:</span> {item.matchedTerms.join(", ")}
            </>
          )}
          {item.matchedTerms.length > 0 && item.missingTerms.length > 0 && <span className="mx-1.5 text-brass">◆</span>}
          {item.missingTerms.length > 0 && (
            <>
              <span className="font-medium text-warning">Not found:</span> {item.missingTerms.join(", ")}
            </>
          )}
        </p>
      )}
      {item.excerpts.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {item.excerpts.map((excerpt, index) => (
            <Quote key={index} {...excerpt} />
          ))}
        </div>
      )}
      {item.note && <p className="mt-2 text-xs text-muted">{item.note}</p>}
    </li>
  );
}

interface Props {
  job: ScreeningJob;
  application: ScreeningApplication;
}

// Deterministic, local comparison of the submitted application against the role. No external services are called.
export function ScreeningInsightsPanel({ job, application }: Props) {
  const { alignment, brief, prompts, disclaimer } = buildScreeningInsights(job, application);
  const order: RequirementStatus[] = ["matched", "partial", "unverified", "missing"];
  const sorted = [...alignment.items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));

  return (
    <div className="space-y-5 rounded-lg border border-line bg-alt p-4">
      <p className="text-xs leading-5 text-muted">{disclaimer}</p>

      <Block title="Application brief" icon={ClipboardList}>
        <p className="text-sm leading-6 text-ink">{brief.summary}</p>
        {brief.skills.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Skills listed by the candidate">
            {brief.skills.map((skill) => (
              <li key={skill} className="rounded-sm border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink">
                {skill}
              </li>
            ))}
          </ul>
        )}
        {brief.quotes.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {brief.quotes.map((quote, index) => (
              <Quote key={index} {...quote} />
            ))}
          </div>
        )}
        {brief.notProvided.length > 0 && (
          <p className="mt-3 text-xs text-muted">Not provided: {brief.notProvided.join(", ")}.</p>
        )}
      </Block>

      <Block title="Role alignment" icon={ScanSearch}>
        {alignment.total === 0 ? (
          <p className="text-sm text-muted">This role lists no requirements to compare against.</p>
        ) : (
          <>
            <p className="mb-2 text-sm text-ink">
              <span className="font-mono tabular-nums">
                {alignment.matched} of {alignment.total}
              </span>{" "}
              requirements are evidenced in the application text.
              {!alignment.hasApplicationText && " The candidate left the skills, cover note and work setup fields empty."}
            </p>
            <ul className="space-y-2">
              {sorted.map((item) => (
                <RequirementRow key={item.requirement} item={item} />
              ))}
            </ul>
          </>
        )}
      </Block>

      <Block title="Interview prompts" icon={MessageCircleQuestion}>
        {prompts.length === 0 ? (
          <p className="text-sm text-muted">
            {alignment.total === 0
              ? "Add requirements to the role to get tailored prompts."
              : "Every listed requirement is evidenced in the application. The standard question set still applies."}
          </p>
        ) : (
          <ol className="space-y-3">
            {prompts.map((prompt) => (
              <li key={prompt.question} className="rounded-lg border border-line bg-surface p-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-fog">
                  {CRITERION_LABELS[prompt.criterion]}
                </p>
                <p className="mt-1 text-sm text-ink">{prompt.question}</p>
                <p className="mt-1.5 text-xs text-muted">{prompt.followUp}</p>
              </li>
            ))}
          </ol>
        )}
      </Block>
    </div>
  );
}
