"use client";

import { Award, ExternalLink, FileText } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { APPLICATION_STATUS_LABELS, errorMessage, formatDate } from "@/lib/client";
import { buildComparison, type ComparisonColumn } from "@/lib/compare";
import { SCORECARD_CRITERIA, type ApplicationDetail, type CompareResponse } from "@/lib/types";
import { Badge, ErrorAlert, Modal, Spinner } from "../ui";
import { RatingDots, RecommendationBadge } from "../scorecard-view";
import { useAdminFetch } from "./use-admin-fetch";

function Row({ label, columns, render }: { label: string; columns: ComparisonColumn[]; render: (c: ComparisonColumn) => ReactNode }) {
  return (
    <tr className="align-top">
      <th scope="row" className="w-32 bg-alt px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </th>
      {columns.map((column) => (
        <td key={column.id} className="min-w-56 border-l border-line px-3 py-3 text-sm text-ink">
          {render(column)}
        </td>
      ))}
    </tr>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-fog">{children}</span>;
}

function ComparisonTable({ columns }: { columns: ComparisonColumn[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <td className="bg-alt" />
            {columns.map((column) => (
              <th key={column.id} scope="col" className="border-l border-line px-3 py-3 text-left align-top">
                <p className="text-sm font-semibold text-ink">{column.name}</p>
                <a href={`mailto:${column.email}`} className="block break-all text-xs font-normal text-muted hover:text-link">
                  {column.email}
                </a>
                <p className="mt-1 text-xs font-normal text-muted">{column.role}</p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          <Row
            label="Stage"
            columns={columns}
            render={(c) => (
              <>
                <Badge value={c.stage} label={APPLICATION_STATUS_LABELS[c.stage]} />
                <p className="mt-1.5 text-xs text-muted">Applied {formatDate(c.applied_at)}</p>
              </>
            )}
          />
          <Row
            label="Manager rating"
            columns={columns}
            render={(c) =>
              c.average_rating === null ? (
                <Muted>Not rated yet</Muted>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold tabular-nums text-ink">{c.average_rating.toFixed(1)}</span>
                  <span className="text-xs text-muted">/ 5</span>
                  {c.top_rated && (
                    <span className="inline-flex items-center gap-1 rounded-sm bg-warning-bg px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest text-warning ring-1 ring-inset ring-warning/25">
                      <Award className="size-3" aria-hidden />
                      Highest rated
                    </span>
                  )}
                </div>
              )
            }
          />
          <Row
            label="Qualifications"
            columns={columns}
            render={(c) =>
              c.qualifications.length === 0 ? (
                <Muted>Nothing provided</Muted>
              ) : (
                <dl className="space-y-2">
                  {c.qualifications.map(({ label, value }) => (
                    <div key={label}>
                      <dt className="text-xs text-fog">{label}</dt>
                      <dd className="whitespace-pre-line break-words">{value}</dd>
                    </div>
                  ))}
                </dl>
              )
            }
          />
          <Row
            label="Resume highlights"
            columns={columns}
            render={(c) => (
              <div className="space-y-2">
                {c.resume.file ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-link">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="break-all">{c.resume.file}</span>
                  </p>
                ) : (
                  <Muted>No resume file</Muted>
                )}
                {c.resume.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {c.resume.links.map((link) => (
                      <a
                        key={link.label}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-alt px-2.5 py-0.5 text-xs font-medium text-ink ring-1 ring-inset ring-line hover:bg-alt"
                      >
                        {link.label}
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ))}
                  </div>
                )}
                {c.resume.cover_note && <p className="text-xs italic text-muted">“{c.resume.cover_note}”</p>}
              </div>
            )}
          />
          <Row
            label="Scorecards"
            columns={columns}
            render={(c) =>
              c.scorecards.length === 0 ? (
                <Muted>No scorecards yet</Muted>
              ) : (
                <div className="space-y-3">
                  {c.scorecards.map((card, index) => (
                    <div key={index} className="rounded-lg border border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-ink">{card.reviewer}</span>
                        <RecommendationBadge value={card.recommendation} />
                      </div>
                      <dl className="mt-2 space-y-1">
                        {SCORECARD_CRITERIA.map(({ key, label }) => (
                          <div key={key} className="flex items-center justify-between gap-2 text-xs">
                            <dt className="text-muted">{label}</dt>
                            <dd className="flex items-center gap-1.5">
                              <RatingDots value={card[key]} label={label} />
                              <span className="w-5 text-right font-medium tabular-nums">{card[key]}</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs text-muted">{card.summary}</p>
                    </div>
                  ))}
                </div>
              )
            }
          />
        </tbody>
      </table>
    </div>
  );
}

export function CandidateComparison({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const adminFetch = useAdminFetch();
  const [details, setDetails] = useState<ApplicationDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    let cancelled = false;
    adminFetch<CompareResponse>(`/api/applications/compare?ids=${key}`)
      .then((res) => {
        if (!cancelled) setDetails(res.data);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [adminFetch, key]);

  const columns = useMemo(() => (details ? buildComparison(details) : null), [details]);

  return (
    <Modal title="Compare candidates" onClose={onClose} extraWide>
      {error ? <ErrorAlert message={error} /> : columns ? <ComparisonTable columns={columns} /> : <Spinner label="Loading candidates" />}
    </Modal>
  );
}
