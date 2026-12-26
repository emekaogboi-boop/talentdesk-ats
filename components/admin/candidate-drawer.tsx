"use client";

import { CalendarClock, Download, ExternalLink, EyeOff, FileText, History, MessageSquareText, Save, ScanSearch, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { APPLICATION_STATUS_LABELS, errorMessage, formatDateTime, formatFileSize } from "@/lib/client";
import {
  APPLICATION_STATUSES,
  INTERVIEW_FORMAT_LABELS,
  type ApplicationDetail,
  type ApplicationDetailResponse,
  type ApplicationStatus,
  type AuditEntry,
  type InterviewDetails,
} from "@/lib/types";
import { Button, Drawer, ErrorAlert, Spinner, StatusSelect, inputClass } from "../ui";
import { ScorecardView } from "../scorecard-view";
import { ScreeningInsightsPanel } from "../screening-insights-panel";
import { InterviewScheduleModal } from "./interview-form";
import { useAdminFetch } from "./use-admin-fetch";

const ROLE_LABELS: Record<AuditEntry["actor_role"], string> = {
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  candidate: "Candidate",
  system: "System",
};

function auditText(entry: AuditEntry): string {
  switch (entry.action) {
    case "application_submitted":
      return "Application submitted";
    case "stage_changed":
      return `Moved ${entry.from_status ? `from ${APPLICATION_STATUS_LABELS[entry.from_status]} ` : ""}to ${
        entry.to_status ? APPLICATION_STATUS_LABELS[entry.to_status] : "a new stage"
      }`;
    case "notes_updated":
      return entry.detail ?? "Internal notes updated";
    case "scorecard_submitted":
      return `Scorecard submitted: ${entry.detail ?? ""}`;
    case "interview_scheduled":
      return `Interview scheduled: ${entry.detail ?? ""}`;
    case "candidate_withdrew":
      return "Candidate withdrew the application";
  }
}

function Section({ title, icon: Icon, children }: { title: string; icon?: LucideIcon; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-5">
      <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-medium text-ink">
        {Icon && <Icon className="size-4 text-muted" aria-hidden />}
        {title}
      </h3>
      {children}
    </section>
  );
}

function LinkPill({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-full bg-alt px-2.5 py-0.5 text-xs font-medium text-ink ring-1 ring-inset ring-line transition-colors hover:bg-alt"
    >
      {label}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

interface Props {
  applicationId: string;
  // Prefills the interviewer when booking the first interview (the role's hiring manager).
  defaultInterviewer?: string | null;
  onClose: () => void;
  // Called after the stage or notes were saved, so the list and the dashboard counts can refresh.
  onChanged: () => void;
}

export function CandidateDrawer({ applicationId, defaultInterviewer, onClose, onChanged }: Props) {
  const adminFetch = useAdminFetch();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [changingStage, setChangingStage] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<ApplicationDetailResponse>(`/api/applications/${applicationId}`);
      setDetail(res.data);
      setLoadError(null);
      return res.data;
    } catch (e) {
      setLoadError(errorMessage(e));
      return null;
    }
  }, [adminFetch, applicationId]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch when the drawer opens
    void load().then((loaded) => {
      if (!cancelled && loaded) setNotes(loaded.application.admin_notes ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function patch(body: { status?: ApplicationStatus; admin_notes?: string; interview?: InterviewDetails }) {
    setActionError(null);
    await adminFetch(`/api/applications/${applicationId}`, { method: "PATCH", body: JSON.stringify(body) });
    await load();
    onChanged();
  }

  async function changeStage(status: ApplicationStatus) {
    // Booking details come with the stage, so it only changes once the interview form is saved.
    if (status === "interview_scheduled") {
      setScheduling(true);
      return;
    }
    setChangingStage(true);
    try {
      await patch({ status });
    } catch (e) {
      setActionError(`Couldn't change the stage: ${errorMessage(e)}`);
    } finally {
      setChangingStage(false);
    }
  }

  async function saveInterview(interview: InterviewDetails) {
    await patch({ status: "interview_scheduled", interview });
    setScheduling(false);
  }

  async function saveNotes() {
    setSavingNotes(true);
    try {
      await patch({ admin_notes: notes });
    } catch (e) {
      setActionError(`Couldn't save notes: ${errorMessage(e)}`);
    } finally {
      setSavingNotes(false);
    }
  }

  const app = detail?.application;
  const notesDirty = app ? notes.trim() !== (app.admin_notes ?? "") : false;
  const details = app
    ? ([
        ["Phone", app.phone],
        ["Location", app.location],
        ["Start date", app.availability],
        ["Work authorization", app.work_authorization],
        ["Work setup", app.work_setup_answer],
        ["Skills", app.skills_summary],
        ["Cover note", app.cover_letter],
      ] as const).filter(([, value]) => value)
    : [];

  return (
    <Drawer
      title={app?.full_name ?? "Candidate"}
      subtitle={app ? `${app.job.title} · ${app.job.department}` : undefined}
      onClose={scheduling ? () => {} : onClose}
    >
      {loadError && !detail ? (
        <ErrorAlert message={loadError} onRetry={() => void load()} />
      ) : !detail || !app ? (
        <Spinner label="Loading candidate" />
      ) : (
        <div className="space-y-5">
          {actionError && <ErrorAlert message={actionError} />}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href={`mailto:${app.email}`} className="break-all text-sm text-link hover:underline">
              {app.email}
            </a>
            <StatusSelect
              value={app.status}
              disabled={changingStage || app.status === "withdrawn"}
              onChange={(next) => void changeStage(next as ApplicationStatus)}
              ariaLabel={`Stage for ${app.full_name}`}
              options={APPLICATION_STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABELS[s] }))}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {app.resume_path && (
              <span className="inline-flex flex-wrap items-center overflow-hidden rounded-xl bg-info-bg text-xs font-medium text-link ring-1 ring-inset ring-info/25">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5">
                  <FileText className="size-3" aria-hidden />
                  <span className="max-w-[10rem] truncate" title={app.resume_filename ?? "resume.pdf"}>
                    {app.resume_filename ?? "resume.pdf"}
                  </span>
                  {app.resume_size !== null && <span className="text-brass-text">({formatFileSize(app.resume_size)})</span>}
                </span>
                {app.resume_path.toLowerCase().endsWith(".pdf") && <a
                  href={`/api/applications/${app.id}/resume`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Preview resume for ${app.full_name}`}
                  className="border-l border-info/20 px-2 py-0.5 hover:bg-info-bg"
                >
                  Preview PDF
                </a>}
                <a
                  href={`/api/applications/${app.id}/resume?download=1`}
                  aria-label={`Download resume for ${app.full_name}`}
                  className="inline-flex items-center gap-1 border-l border-info/20 px-2 py-0.5 hover:bg-info-bg"
                >
                  <Download className="size-3" aria-hidden />
                  Download
                </a>
              </span>
            )}
            {app.resume_url && <LinkPill href={app.resume_url} label="Resume link" />}
            {app.linkedin_url && <LinkPill href={app.linkedin_url} label="LinkedIn" />}
            {app.github_url && <LinkPill href={app.github_url} label="GitHub / Portfolio" />}
          </div>

          {details.length > 0 && (
            <dl className="space-y-2 text-sm">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">{label}</dt>
                  <dd className="whitespace-pre-line break-words text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          <Section title="Screening insights" icon={ScanSearch}>
            <ScreeningInsightsPanel
              job={app.job}
              application={{ ...app, has_resume: Boolean(app.resume_path || app.resume_url) }}
            />
          </Section>

          {app.interview_at && app.interview_format && (
            <Section title="Interview" icon={CalendarClock}>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">When</dt>
                  <dd className="text-ink">{formatDateTime(app.interview_at)}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">Format</dt>
                  <dd className="text-ink">{INTERVIEW_FORMAT_LABELS[app.interview_format]}</dd>
                </div>
                {app.interviewer_email && (
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">Interviewer</dt>
                    <dd>
                      <a href={`mailto:${app.interviewer_email}`} className="break-all text-link hover:underline">
                        {app.interviewer_email}
                      </a>
                    </dd>
                  </div>
                )}
                {app.interview_link && (
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">Meeting link</dt>
                    <dd>
                      <LinkPill href={app.interview_link} label="Join meeting" />
                    </dd>
                  </div>
                )}
                {app.interview_notes && (
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-fog">Notes shared with the candidate</dt>
                    <dd className="whitespace-pre-line break-words text-ink">{app.interview_notes}</dd>
                  </div>
                )}
              </dl>
              {app.status === "interview_scheduled" && (
                <div className="mt-3 flex justify-end">
                  <Button variant="secondary" size="sm" onClick={() => setScheduling(true)}>
                    Reschedule
                  </Button>
                </div>
              )}
            </Section>
          )}

          <Section title={`Hiring manager scorecards (${detail.scorecards.length})`} icon={MessageSquareText}>
            {detail.scorecards.length === 0 ? (
              <p className="text-sm text-muted">
                No scorecards yet. They appear here as soon as a hiring manager submits one.
              </p>
            ) : (
              <div className="space-y-3">
                {detail.scorecards.map((card) => (
                  <ScorecardView key={card.id} card={card} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Internal recruiter notes" icon={EyeOff}>
            <p className="mb-2 text-xs text-muted">
              Only recruiters can see these. They are never shown to candidates in the portal or to hiring managers.
            </p>
            <label htmlFor="recruiter-notes" className="sr-only">
              Internal recruiter notes
            </label>
            <textarea
              id="recruiter-notes"
              rows={5}
              maxLength={5000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Screening call takeaways, salary expectations, concerns…"
              className={inputClass}
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" onClick={() => void saveNotes()} loading={savingNotes} disabled={!notesDirty}>
                {!savingNotes && <Save className="size-3.5" aria-hidden />}
                Save notes
              </Button>
            </div>
          </Section>

          <Section title="Audit & stage history" icon={History}>
            <ol className="space-y-3 border-l border-line pl-4">
              {detail.audit.map((entry) => (
                <li key={entry.id} className="relative text-sm">
                  <span className="absolute -left-[1.3rem] top-1.5 size-2 rounded-full bg-cta ring-2 ring-surface" aria-hidden />
                  <p className="text-ink">{auditText(entry)}</p>
                  <p className="text-xs text-muted">
                    {entry.actor_name} · {ROLE_LABELS[entry.actor_role]} · {formatDateTime(entry.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      )}

      {scheduling && app && (
        <InterviewScheduleModal
          candidateName={app.full_name}
          initial={
            app.interview_at && app.interview_format && app.status === "interview_scheduled"
              ? {
                  scheduled_at: app.interview_at,
                  format: app.interview_format,
                  interviewer_email: app.interviewer_email ?? undefined,
                  meeting_link: app.interview_link,
                  notes: app.interview_notes,
                }
              : null
          }
          defaultInterviewer={defaultInterviewer}
          onSubmit={saveInterview}
          onClose={() => setScheduling(false)}
        />
      )}
    </Drawer>
  );
}
