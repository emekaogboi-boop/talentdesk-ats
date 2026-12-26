"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Columns3,
  Download,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACTION_QUEUE_LABELS, APPLICATION_STATUS_LABELS, errorMessage, formatDate } from "@/lib/client";
import { defaultDirection } from "@/lib/pipeline";
import {
  APPLICATION_STATUSES,
  MAX_COMPARE_CANDIDATES,
  RECOMMENDATIONS,
  RECOMMENDATION_LABELS,
  type ActionQueue,
  type ApplicationResponse,
  type ApplicationSort,
  type ApplicationsResponse,
  type ApplicationStatus,
  type ApplicationWithJob,
  type InterviewDetails,
  type Recommendation,
  type SortDirection,
  type StaffJob,
} from "@/lib/types";
import { Button, EmptyState, ErrorAlert, Spinner, StatusSelect, buttonClass, inputClass } from "../ui";
import { RecommendationBadge } from "../scorecard-view";
import { CandidateComparison } from "./candidate-comparison";
import { CandidateDrawer } from "./candidate-drawer";
import { InterviewScheduleModal } from "./interview-form";
import { useAdminFetch } from "./use-admin-fetch";

const PAGE_SIZE = 10;

const SORT_OPTIONS: { value: string; label: string; sort: ApplicationSort; dir: SortDirection }[] = [
  { value: "created_at:desc", label: "Newest applied", sort: "created_at", dir: "desc" },
  { value: "created_at:asc", label: "Oldest applied", sort: "created_at", dir: "asc" },
  { value: "status:asc", label: "Stage: earliest first", sort: "status", dir: "asc" },
  { value: "status:desc", label: "Stage: latest first", sort: "status", dir: "desc" },
  { value: "rating:desc", label: "Rating: highest first", sort: "rating", dir: "desc" },
  { value: "rating:asc", label: "Rating: lowest first", sort: "rating", dir: "asc" },
];

interface Props {
  jobs: StaffJob[] | null;
  // Active "Action Required" queue filter, set from the dashboard bar.
  queue: ActionQueue | null;
  onQueueChange: (queue: ActionQueue | null) => void;
  onStatusChanged: () => void;
}

function SortHeader({
  label,
  column,
  sort,
  dir,
  onSort,
  className = "",
}: {
  label: string;
  column: ApplicationSort;
  sort: ApplicationSort;
  dir: SortDirection;
  onSort: (column: ApplicationSort) => void;
  className?: string;
}) {
  const active = sort === column;
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-4 py-3 font-medium ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink ${active ? "text-ink" : ""}`}
      >
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </th>
  );
}

export function ApplicantsPipeline({ jobs, queue, onQueueChange, onStatusChanged }: Props) {
  const adminFetch = useAdminFetch();

  const [board, setBoard] = useState(false);
  const [rows, setRows] = useState<ApplicationWithJob[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "">("");
  const [jobFilter, setJobFilter] = useState("");
  const [recommendationFilter, setRecommendationFilter] = useState<Recommendation | "">("");
  const [sort, setSort] = useState<ApplicationSort>("created_at");
  const [dir, setDir] = useState<SortDirection>("desc");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [openRow, setOpenRow] = useState<ApplicationWithJob | null>(null);
  const [selected, setSelected] = useState<ReadonlyMap<string, ApplicationWithJob>>(new Map());
  const [comparing, setComparing] = useState(false);
  const [scheduling, setScheduling] = useState<ApplicationWithJob | null>(null);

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

  // The same filters feed the list and the CSV export, so the file always matches what is on screen.
  const filterParams = useCallback(() => {
    const params = new URLSearchParams({ sort, dir });
    if (statusFilter) params.set("status", statusFilter);
    if (queue) params.set("queue", queue);
    if (jobFilter) params.set("job_id", jobFilter);
    if (recommendationFilter) params.set("recommendation", recommendationFilter);
    if (debouncedSearch) params.set("q", debouncedSearch);
    return params;
  }, [sort, dir, statusFilter, queue, jobFilter, recommendationFilter, debouncedSearch]);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    const params = filterParams();
    params.set("page", String(page));
    params.set("page_size", String(PAGE_SIZE));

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
  }, [adminFetch, filterParams, page]);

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

  const managerFor = (jobId: string) => jobs?.find((j) => j.id === jobId)?.hiring_manager_email;

  function applySort(nextSort: ApplicationSort, nextDir: SortDirection) {
    setSort(nextSort);
    setDir(nextDir);
    setPage(1);
  }

  function toggleSort(column: ApplicationSort) {
    if (column === sort) applySort(column, dir === "asc" ? "desc" : "asc");
    else applySort(column, defaultDirection(column));
  }

  function toggleSelected(row: ApplicationWithJob) {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(row.id)) next.delete(row.id);
      else if (next.size < MAX_COMPARE_CANDIDATES) next.set(row.id, row);
      return next;
    });
  }

  async function changeStatus(row: ApplicationWithJob, status: ApplicationStatus) {
    if (status === row.status || row.status === "withdrawn" || pendingIds.has(row.id)) return;
    if (["hired", "withdrawn", "rejected", "offer_sent"].includes(status) &&
        !window.confirm("Move " + row.full_name + " to " + APPLICATION_STATUS_LABELS[status] + "?")) return;
    // Booking details come with the stage, so it only changes once the interview form is saved.
    if (status === "interview_scheduled") {
      setScheduling(row);
      return;
    }
    const previous = row.status;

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

  async function scheduleInterview(row: ApplicationWithJob, interview: InterviewDetails) {
    const res = await adminFetch<ApplicationResponse>(`/api/applications/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "interview_scheduled", interview }),
    });
    setRows((current) => current?.map((r) => (r.id === row.id ? res.data : r)) ?? current);
    setScheduling(null);
    onStatusChanged();
    void load();
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtering = Boolean(statusFilter || queue || jobFilter || recommendationFilter || debouncedSearch);
  const atSelectionLimit = selected.size >= MAX_COMPARE_CANDIDATES;

  return (
    <section aria-labelledby="applicants-heading">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="applicants-heading" className="text-lg font-semibold text-ink">
          Applicants
        </h2>
        {queue && (
          <button
            type="button"
            onClick={() => onQueueChange(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-info-bg px-3 py-1 text-xs font-medium text-link ring-1 ring-inset ring-info/25 hover:bg-info-bg"
          >
            {ACTION_QUEUE_LABELS[queue]}
            <X className="size-3.5" aria-label="Clear filter" />
          </button>
        )}
        {total > 0 && (
          <a
            href={`/api/applications/export?${filterParams()}`}
            download
            className={`${buttonClass("secondary", "sm")} ml-auto`}
          >
            <Download className="size-3.5" aria-hidden />
            Export CSV
          </a>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_10rem_11rem_9rem_11rem]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-fog" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, skills or notes"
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
          aria-label="Filter by stage"
          className={inputClass}
        >
          <option value="">All stages</option>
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
          aria-label="Filter by role"
          className={inputClass}
        >
          <option value="">All roles</option>
          {(jobs ?? []).map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <select
          value={recommendationFilter}
          onChange={(e) => {
            setRecommendationFilter(e.target.value as Recommendation | "");
            setPage(1);
          }}
          aria-label="Filter by recommendation"
          className={inputClass}
        >
          <option value="">Any recommendation</option>
          {RECOMMENDATIONS.map((r) => (
            <option key={r} value={r}>
              {RECOMMENDATION_LABELS[r]}
            </option>
          ))}
        </select>
        <select
          value={`${sort}:${dir}`}
          onChange={(e) => {
            const option = SORT_OPTIONS.find((o) => o.value === e.target.value);
            if (option) applySort(option.sort, option.dir);
          }}
          aria-label="Sort applicants"
          className={inputClass}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {selected.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-info-bg/60 px-3 py-2">
          <span className="text-sm text-ink">
            {selected.size} of {MAX_COMPARE_CANDIDATES} selected:
          </span>
          {[...selected.values()].map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => toggleSelected(row)}
              className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-ink ring-1 ring-inset ring-line hover:bg-alt"
            >
              {row.full_name}
              <X className="size-3" aria-label={`Remove ${row.full_name} from comparison`} />
            </button>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Map())}>
              Clear
            </Button>
            <Button size="sm" onClick={() => setComparing(true)} disabled={selected.size < 2}>
              <Columns3 className="size-3.5" aria-hidden />
              Compare ({selected.size})
            </Button>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" aria-pressed={!board} onClick={() => setBoard(false)}>Table</Button>
        <Button size="sm" variant="ghost" aria-pressed={board} onClick={() => setBoard(true)}>Stage board</Button>
        {board && <p className="text-xs text-muted">Current page only. Drag a card or choose a stage below its name.</p>}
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
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          {board ? (
            <div className="flex gap-3 overflow-x-auto bg-alt p-3" aria-label="Hiring stages">
              {APPLICATION_STATUSES.map((stage) => {
                const members = rows.filter((row) => row.status === stage);
                return (
                  <section key={stage} className="min-h-48 w-64 shrink-0 rounded-xl border border-line p-3 hover:border-focus"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const id = event.dataTransfer.getData("application/x-talentdesk");
                      const row = rows.find((item) => item.id === id);
                      if (row) void changeStatus(row, stage);
                    }}>
                    <h3 className="flex justify-between text-sm font-semibold text-ink">{APPLICATION_STATUS_LABELS[stage]} <span>{members.length}</span></h3>
                    {members.map((row) => (
                      <div key={row.id} className="mt-3 space-y-3 rounded-lg border border-line bg-surface p-3 shadow-card"
                        draggable={row.status !== "withdrawn" && !pendingIds.has(row.id)}
                        onDragStart={(event) => event.dataTransfer.setData("application/x-talentdesk", row.id)}>
                        <button className="block break-words text-left text-sm font-semibold text-link hover:underline" onClick={() => setOpenRow(row)}>{row.full_name}</button>
                        <p className="text-xs text-muted">{row.job.title}</p>
                        <StatusSelect value={row.status} disabled={pendingIds.has(row.id) || row.status === "withdrawn"}
                          options={APPLICATION_STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABELS[s] }))}
                          ariaLabel={"Move " + row.full_name} onChange={(value) => void changeStatus(row, value as ApplicationStatus)} />
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-alt text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="w-10 py-3 pl-4">
                    <span className="sr-only">Select to compare</span>
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">Applicant</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Role</th>
                  <SortHeader
                    label="Applied"
                    column="created_at"
                    sort={sort}
                    dir={dir}
                    onSort={toggleSort}
                    className="hidden lg:table-cell"
                  />
                  <SortHeader
                    label="Rating"
                    column="rating"
                    sort={sort}
                    dir={dir}
                    onSort={toggleSort}
                    className="hidden md:table-cell"
                  />
                  <SortHeader label="Stage" column="status" sort={sort} dir={dir} onSort={toggleSort} />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const isSelected = selected.has(row.id);
                  return (
                    <tr key={row.id} className={isSelected ? "bg-info-bg/40" : undefined}>
                      <td className="py-3 pl-4 align-top">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!isSelected && atSelectionLimit}
                          onChange={() => toggleSelected(row)}
                          aria-label={`Select ${row.full_name} for comparison`}
                          className="mt-1 size-4 rounded border-line text-link focus:ring-focus/30 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-ink">{row.full_name}</div>
                        <a
                          href={`mailto:${row.email}`}
                          className="mt-0.5 block break-all text-muted hover:text-link"
                        >
                          {row.email}
                        </a>
                        <div className="mt-1 text-xs text-muted md:hidden">{row.job.title}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenRow(row)}
                            aria-label={`Open candidate details for ${row.full_name}`}
                            className="rounded-md bg-info-bg px-2.5 py-1 text-xs font-medium text-link ring-1 ring-inset ring-info/25 hover:bg-info-bg"
                          >
                            View details
                          </button>
                          {row.scorecard_count > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-sm bg-success-bg px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest text-success ring-1 ring-inset ring-success/25">
                              <ClipboardCheck className="size-3" aria-hidden />
                              {row.scorecard_count} {row.scorecard_count === 1 ? "scorecard" : "scorecards"}
                            </span>
                          )}
                          {row.admin_notes && (
                            <span className="rounded-full bg-alt px-2 py-0.5 text-xs font-medium text-muted">
                              Notes
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 align-top md:table-cell">
                        <div className="text-ink">{row.job.title}</div>
                        <div className="text-xs text-muted">{row.job.department}</div>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 align-top text-muted lg:table-cell">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="hidden px-4 py-3 align-top md:table-cell">
                        {row.scorecard_average === null ? (
                          <span className="text-fog">–</span>
                        ) : (
                          <div className="space-y-1">
                            <div className="font-semibold tabular-nums text-ink">
                              {row.scorecard_average.toFixed(1)}
                              <span className="text-xs font-normal text-muted"> / 5</span>
                            </div>
                            {row.scorecard_recommendation && <RecommendationBadge value={row.scorecard_recommendation} />}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <StatusSelect
                          value={row.status}
                          disabled={pendingIds.has(row.id) || row.status === "withdrawn"}
                          onChange={(next) => void changeStatus(row, next as ApplicationStatus)}
                          ariaLabel={`Status for ${row.full_name}`}
                          options={APPLICATION_STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABELS[s] }))}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}

          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted">
            <span>
              {total} {total === 1 ? "applicant" : "applicants"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1}
                aria-label="Previous page"
                className="rounded-md border border-line p-1.5 hover:bg-alt disabled:opacity-40"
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
                className="rounded-md border border-line p-1.5 hover:bg-alt disabled:opacity-40"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      {openRow && (
        <CandidateDrawer
          applicationId={openRow.id}
          defaultInterviewer={managerFor(openRow.job_id)}
          onClose={() => setOpenRow(null)}
          onChanged={() => {
            onStatusChanged();
            void load();
          }}
        />
      )}

      {scheduling && (
        <InterviewScheduleModal
          candidateName={scheduling.full_name}
          defaultInterviewer={managerFor(scheduling.job_id)}
          onSubmit={(interview) => scheduleInterview(scheduling, interview)}
          onClose={() => setScheduling(null)}
        />
      )}

      {comparing && <CandidateComparison ids={[...selected.keys()]} onClose={() => setComparing(false)} />}
    </section>
  );
}
