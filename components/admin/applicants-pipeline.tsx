"use client";

import { ChevronLeft, ChevronRight, ClipboardCheck, Search, UsersRound, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACTION_QUEUE_LABELS, APPLICATION_STATUS_LABELS, errorMessage, formatDate } from "@/lib/client";
import {
  APPLICATION_STATUSES,
  type ActionQueue,
  type ApplicationResponse,
  type ApplicationsResponse,
  type ApplicationStatus,
  type ApplicationWithJob,
  type Job,
} from "@/lib/types";
import { EmptyState, ErrorAlert, inputClass, Spinner, StatusSelect } from "../ui";
import { CandidateDrawer } from "./candidate-drawer";
import { useAdminFetch } from "./use-admin-fetch";

const PAGE_SIZE = 10;

interface Props {
  jobs: Job[] | null;
  // Active "Action Required" queue filter, set from the dashboard bar.
  queue: ActionQueue | null;
  onQueueChange: (queue: ActionQueue | null) => void;
  onStatusChanged: () => void;
}

export function ApplicantsPipeline({ jobs, queue, onQueueChange, onStatusChanged }: Props) {
  const adminFetch = useAdminFetch();

  const [rows, setRows] = useState<ApplicationWithJob[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "">("");
  const [jobFilter, setJobFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  // Optimistic statuses that haven't been confirmed yet; a list refetch must not overwrite them.
  const optimistic = useRef(new Map<string, ApplicationStatus>());
  const requestSeq = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- back to page 1 whenever the queue changes
    setPage(1);
  }, [queue]);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
    if (statusFilter) params.set("status", statusFilter);
    if (queue) params.set("queue", queue);
    if (jobFilter) params.set("job_id", jobFilter);
    if (debouncedSearch) params.set("q", debouncedSearch);

    try {
      const res = await adminFetch<ApplicationsResponse>(`/api/applications?${params}`);
      if (seq !== requestSeq.current) return;
      if (res.data.length === 0 && res.total > 0 && page > 1) {
        setPage(Math.ceil(res.total / PAGE_SIZE));
        return;
      }
      setRows(
        res.data.map((row) =>
          optimistic.current.has(row.id) ? { ...row, status: optimistic.current.get(row.id)! } : row,
        ),
      );
      setTotal(res.total);
      setLoadError(null);
    } catch (e) {
      if (seq !== requestSeq.current) return;
      setLoadError(errorMessage(e));
    }
  }, [adminFetch, page, statusFilter, queue, jobFilter, debouncedSearch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on filter change
    void load();
  }, [load]);

  const setPending = (id: string, pending: boolean) =>
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });

  async function changeStatus(row: ApplicationWithJob, status: ApplicationStatus) {
    const previous = row.status;
    if (status === previous) return;

    setRowError(null);
    setPending(row.id, true);
    optimistic.current.set(row.id, status);
    setRows((current) => current?.map((r) => (r.id === row.id ? { ...r, status } : r)) ?? current);

    try {
      const res = await adminFetch<ApplicationResponse>(`/api/applications/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      optimistic.current.delete(row.id);
      setRows((current) => current?.map((r) => (r.id === row.id ? res.data : r)) ?? current);
      onStatusChanged();
      // The server may have changed other rows or filter membership, and an
      // in-flight list request could carry the old status, so always re-sync.
      void load();
    } catch (e) {
      optimistic.current.delete(row.id);
      setRows((current) => current?.map((r) => (r.id === row.id ? { ...r, status: previous } : r)) ?? current);
      setRowError(`Couldn't update ${row.full_name}: ${errorMessage(e)}`);
    } finally {
      setPending(row.id, false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtering = Boolean(statusFilter || queue || jobFilter || debouncedSearch);

  return (
    <section aria-labelledby="applicants-heading">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="applicants-heading" className="text-lg font-semibold text-slate-900">
          Applicants
        </h2>
        {queue && (
          <button
            type="button"
            onClick={() => onQueueChange(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20 hover:bg-indigo-100"
          >
            {ACTION_QUEUE_LABELS[queue]}
            <X className="size-3.5" aria-label="Clear filter" />
          </button>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_11rem_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email"
            aria-label="Search applicants"
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ApplicationStatus | "");
            setPage(1);
          }}
          aria-label="Filter by status"
          className={inputClass}
        >
          <option value="">All statuses</option>
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {APPLICATION_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          value={jobFilter}
          onChange={(e) => {
            setJobFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by job"
          className={inputClass}
        >
          <option value="">All jobs</option>
          {(jobs ?? []).map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
      </div>

      {rowError && (
        <div className="mb-4">
          <ErrorAlert message={rowError} />
        </div>
      )}

      {loadError ? (
        <ErrorAlert message={loadError} onRetry={load} />
      ) : rows === null ? (
        <Spinner label="Loading applicants" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={filtering ? "No applicants match your filters" : "No applicants yet"}
          hint={filtering ? "Try clearing a filter." : "New applications will show up here as they arrive."}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Applicant</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Role</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">Applied</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-950">{row.full_name}</div>
                      <a
                        href={`mailto:${row.email}`}
                        className="mt-0.5 block break-all text-slate-500 hover:text-indigo-700"
                      >
                        {row.email}
                      </a>
                      <div className="mt-1 text-xs text-slate-500 md:hidden">{row.job.title}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenId(row.id)}
                          aria-label={`Open candidate details for ${row.full_name}`}
                          className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20 hover:bg-indigo-100"
                        >
                          View details
                        </button>
                        {row.scorecard_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            <ClipboardCheck className="size-3" aria-hidden />
                            {row.scorecard_count} {row.scorecard_count === 1 ? "scorecard" : "scorecards"}
                          </span>
                        )}
                        {row.admin_notes && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            Notes
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 align-top md:table-cell">
                      <div className="text-slate-900">{row.job.title}</div>
                      <div className="text-xs text-slate-500">{row.job.department}</div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 align-top text-slate-500 lg:table-cell">
                      {formatDate(row.created_at)}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StatusSelect
                        value={row.status}
                        disabled={pendingIds.has(row.id)}
                        onChange={(next) => void changeStatus(row, next as ApplicationStatus)}
                        ariaLabel={`Status for ${row.full_name}`}
                        options={APPLICATION_STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABELS[s] }))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span>
              {total} {total === 1 ? "applicant" : "applicants"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1}
                aria-label="Previous page"
                className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages}
                aria-label="Next page"
                className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      {openId && (
        <CandidateDrawer
          applicationId={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            onStatusChanged();
            void load();
          }}
        />
      )}
    </section>
  );
}
