"use client";

import { Check, Mail, SearchX, XCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  apiFetch,
  ClientApiError,
  errorMessage,
  formatDate,
} from "@/lib/client";
import { CANDIDATE_STATUS_LABELS, CANDIDATE_STATUS_STEPS } from "@/lib/candidate-portal";
import type {
  CandidateStatus,
  PublicApplicationStatus,
  StatusLookupPayload,
  StatusLookupResponse,
} from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass } from "./ui";

const STAGE_HINTS: Record<CandidateStatus, string> = {
  received: "We've received your application and it's waiting for a first look.",
  in_review: "Someone on the team is reading through your application.",
  interview: "You're in the interview stage. Keep an eye on your inbox.",
  offer: "An offer is being prepared for you.",
  hired: "Congratulations, you got the job!",
  not_selected: "The team decided not to move forward with this application.",
  withdrawn: "You withdrew this application.",
};

function StageTracker({ status }: { status: CandidateStatus }) {
  if (status === "withdrawn") {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700">
        <XCircle className="size-4" aria-hidden />
        Application withdrawn
      </p>
    );
  }

  if (status === "not_selected") {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
        <XCircle className="size-4" aria-hidden />
        Not moving forward
      </p>
    );
  }

  const current = CANDIDATE_STATUS_STEPS.indexOf(status);
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1" aria-label="Review stages">
      {CANDIDATE_STATUS_STEPS.map((stage, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={stage} aria-current={active ? "step" : undefined} className="flex flex-col items-center gap-1.5 text-center">
            <span
              className={`flex size-7 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-inset ${
                done
                  ? "bg-indigo-600 text-white ring-indigo-600"
                  : active
                    ? "bg-white text-indigo-700 ring-2 ring-indigo-600"
                    : "bg-white text-slate-400 ring-slate-300"
              }`}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
            </span>
            <span className={`text-[11px] font-medium sm:text-xs ${active ? "text-indigo-700" : done ? "text-slate-700" : "text-slate-400"}`}>
              {CANDIDATE_STATUS_LABELS[stage]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusLookup() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<PublicApplicationStatus[] | null>(null);
  const [searched, setSearched] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setEmailError(undefined);
    setLoading(true);

    const payload: StatusLookupPayload = { email };
    try {
      const res = await apiFetch<StatusLookupResponse>("/api/status", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setResults(res.data);
      setSearched(email.trim().toLowerCase());
    } catch (e) {
      setResults(null);
      if (e instanceof ClientApiError && e.fields?.email) setEmailError(e.fields.email);
      else setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={onSubmit}
        noValidate
        className="rounded-xl border border-t-2 border-slate-200 border-t-indigo-500 bg-white p-6 shadow-sm"
      >
        <Field
          label="Email you applied with"
          htmlFor="status-email"
          error={emailError}
          hint="We'll only show the roles and review stages for this address."
        >
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
            <input
              id="status-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "status-email-error" : undefined}
              className={`${inputClass} pl-9`}
            />
          </div>
        </Field>
        <Button type="submit" loading={loading} className="mt-4 w-full">
          {loading ? "Checking…" : "Check status"}
        </Button>
      </form>

      {error && <ErrorAlert message={error} />}

      <div aria-live="polite">
        {results && results.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <SearchX className="mx-auto size-6 text-slate-400" aria-hidden />
            <h2 className="mt-3 text-base font-semibold text-slate-900">No applications found</h2>
            <p className="mt-1 text-sm text-slate-500">
              We couldn&apos;t find an application for {searched}. Check the spelling, or try the email you used when applying.
            </p>
          </div>
        )}

        {results && results.length > 0 && (
          <ul className="space-y-4">
            {results.map((item) => (
              <li
                key={`${item.job_title}-${item.applied_at}`}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950">{item.job_title}</h2>
                    <p className="text-xs text-slate-500">
                      Applied {formatDate(item.applied_at)} · Updated {formatDate(item.updated_at)}
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                    {CANDIDATE_STATUS_LABELS[item.status]}
                  </span>
                </div>
                <StageTracker status={item.status} />
                <p className="mt-4 text-sm text-slate-600">{STAGE_HINTS[item.status]}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
