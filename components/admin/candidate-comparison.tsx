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
      <th scope="row" className="w-32 bg-slate-50 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </th>
      {columns.map((column) => (
        <td key={column.id} className="min-w-56 border-l border-slate-200 px-3 py-3 text-sm text-slate-800">
          {render(column)}
        </td>
      ))}
    </tr>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-slate-400">{children}</span>;
}

function ComparisonTable({ columns }: { columns: ComparisonColumn[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <td className="bg-slate-50" />
            {columns.map((column) => (
              <th key={column.id} scope="col" className="border-l border-slate-200 px-3 py-3 text-left align-top">
                <p className="text-sm font-semibold text-slate-950">{column.name}</p>
                <a href={`mailto:${column.email}`} className="block break-all text-xs font-normal text-slate-500 hover:text-indigo-700">
                  {column.email}
                </a>
                <p className="mt-1 text-xs font-normal text-slate-500">{column.role}</p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          <Row
            label="Stage"
            columns={columns}
            render={(c) => (
              <>
                <Badge value={c.stage} label={APPLICATION_STATUS_LABELS[c.stage]} />
                <p className="mt-1.5 text-xs text-slate-500">Applied {formatDate(c.applied_at)}</p>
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
                  <span className="text-lg font-semibold tabular-nums text-slate-950">{c.average_rating.toFixed(1)}</span>
                  <span className="text-xs text-slate-500">/ 5</span>
                  {c.top_rated && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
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
                      <dt className="text-xs text-slate-400">{label}</dt>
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
                  <p className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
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
                        className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-100"
                      >
                        {link.label}
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ))}
                  </div>
                )}
                {c.resume.cover_note && <p className="text-xs italic text-slate-600">“{c.resume.cover_note}”</p>}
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
                    <div key={index} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">{card.reviewer}</span>
                        <RecommendationBadge value={card.recommendation} />
                      </div>
                      <dl className="mt-2 space-y-1">
                        {SCORECARD_CRITERIA.map(({ key, label }) => (
                          <div key={key} className="flex items-center justify-between gap-2 text-xs">
                            <dt className="text-slate-500">{label}</dt>
                            <dd className="flex items-center gap-1.5">
                              <RatingDots value={card[key]} label={label} />
                              <span className="w-5 text-right font-medium tabular-nums">{card[key]}</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs text-slate-600">{card.summary}</p>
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
