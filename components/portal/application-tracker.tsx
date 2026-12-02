"use client";

import { Ban, Check, FileText, MessageSquare, RefreshCw, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CANDIDATE_STATUS_LABELS, CANDIDATE_STATUS_STEPS } from "@/lib/candidate-portal";
import { apiFetch, errorMessage, formatDate } from "@/lib/client";
import type {
  CandidateApplication,
  CandidateApplicationResponse,
  CandidateEventKind,
  CandidateTimelineEvent,
} from "@/lib/types";
import { Badge, Button, EmptyState, ErrorAlert, Modal, buttonClass } from "../ui";

const EVENT_ICONS: Record<CandidateEventKind, LucideIcon> = {
  submitted: FileText,
  status: RefreshCw,
  message: MessageSquare,
  withdrawn: Ban,
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Progress({ status }: { status: CandidateApplication["status"] }) {
  const current = CANDIDATE_STATUS_STEPS.indexOf(status);
  if (current === -1) return null;
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Application progress">
      {CANDIDATE_STATUS_STEPS.map((step, index) => {
        const done = index < current || (index === current && step === "hired");
        const active = index === current;
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="flex flex-col items-center gap-1.5 text-center">
            <span
              className={`flex size-6 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-inset ${
                done
                  ? "bg-indigo-600 text-white ring-indigo-600"
                  : active
                    ? "bg-white text-indigo-700 ring-2 ring-indigo-600"
                    : "bg-white text-slate-400 ring-slate-300"
              }`}
            >
              {done ? <Check className="size-3" aria-hidden /> : index + 1}
            </span>
            <span className={`text-[11px] font-medium ${active ? "text-indigo-700" : index < current ? "text-slate-700" : "text-slate-400"}`}>
              {CANDIDATE_STATUS_LABELS[step].replace("Application received", "Received")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Timeline({ events }: { events: CandidateTimelineEvent[] }) {
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-6">
      {events.map((event) => {
        const Icon = EVENT_ICONS[event.kind];
        return (
          <li key={event.id} className="relative">
            <span className="absolute -left-[37px] flex size-6 items-center justify-center rounded-full bg-white text-indigo-600 ring-1 ring-slate-200">
              <Icon className="size-3.5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-slate-900">{event.title}</p>
            {event.body && <p className="mt-0.5 text-sm text-slate-600">{event.body}</p>}
            <time dateTime={event.created_at} className="mt-0.5 block text-xs text-slate-400">
              {formatDateTime(event.created_at)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationCard({
  application,
  onWithdraw,
}: {
  application: CandidateApplication;
  onWithdraw: (application: CandidateApplication) => void;
}) {
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">{application.job_title}</h3>
          <p className="text-xs text-slate-500">
            {application.department} · Applied {formatDate(application.applied_at)} · Last updated{" "}
            {formatDate(application.updated_at)}
          </p>
        </div>
        <Badge value={application.status} label={CANDIDATE_STATUS_LABELS[application.status]} />
      </div>

      <div className="mt-5">
        <Progress status={application.status} />
      </div>

      <div className="mt-5 rounded-lg bg-indigo-50/60 px-4 py-3 ring-1 ring-inset ring-indigo-600/10">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">What happens next</p>
        <p className="mt-1 text-sm text-slate-700">{application.next_action}</p>
      </div>

      <h4 className="mb-3 mt-6 text-sm font-semibold text-slate-900">Communication history</h4>
      <Timeline events={application.timeline} />

      {application.can_withdraw && (
        <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
          <Button variant="danger" size="sm" onClick={() => onWithdraw(application)}>
            Withdraw application
          </Button>
        </div>
      )}
    </li>
  );
}

export function ApplicationTracker({
  applications,
  onUpdated,
}: {
  applications: CandidateApplication[];
  onUpdated: (application: CandidateApplication) => void;
}) {
  const [confirming, setConfirming] = useState<CandidateApplication | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (withdrawing) return;
    setConfirming(null);
    setError(null);
  }

  async function withdraw() {
    if (!confirming) return;
    setWithdrawing(true);
    setError(null);
    try {
      const res = await apiFetch<CandidateApplicationResponse>(`/api/applications/${confirming.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "withdrawn" }),
      });
      onUpdated(res.data);
      setConfirming(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWithdrawing(false);
    }
  }

  if (applications.length === 0) {
    return (
      <EmptyState
        title="No applications yet"
        hint="When you apply for a role, you can follow it here."
        action={
          <Link href="/" className={buttonClass("primary")}>
            Browse open roles
          </Link>
        }
      />
    );
  }

  return (
    <>
      <ul className="space-y-5">
        {applications.map((application) => (
          <ApplicationCard key={application.id} application={application} onWithdraw={setConfirming} />
        ))}
      </ul>

      {confirming && (
        <Modal title="Withdraw application?" onClose={close}>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              You&apos;re about to withdraw your application for{" "}
              <span className="font-medium text-slate-900">{confirming.job_title}</span>. The hiring team will stop
              reviewing it. This can&apos;t be undone from the portal.
            </p>
            {error && <ErrorAlert message={error} />}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close} disabled={withdrawing}>
                Keep application
              </Button>
              <Button
                onClick={() => void withdraw()}
                loading={withdrawing}
                className="border-red-700 bg-red-600 hover:bg-red-700"
              >
                Yes, withdraw
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
