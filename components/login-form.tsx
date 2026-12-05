"use client";

import { ClipboardCheck, KeyRound, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch, ClientApiError, errorMessage } from "@/lib/client";
import type { ReviewerAccess } from "@/lib/reviewer-access";
import type { LoginResponse, StaffRole } from "@/lib/types";
import { Wordmark } from "./site-header";
import { Button, ErrorAlert, Field, inputClass } from "./ui";

const HOME: Record<StaffRole, string> = { recruiter: "/admin", hiring_manager: "/manager" };

type Pending = "form" | StaffRole | null;

export function LoginForm({
  demoAvailable,
  reviewerAccess = null,
}: {
  demoAvailable: boolean;
  reviewerAccess?: ReviewerAccess | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  async function signIn(creds: { email: string; password: string }, source: Exclude<Pending, null>) {
    setError(null);
    setFieldErrors({});
    setPending(source);
    try {
      const res = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(creds),
        signal: AbortSignal.timeout(5_000),
      });
      window.location.assign(HOME[res.data.role]);
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) setFieldErrors(e.fields);
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void signIn({ email, password }, "form");
  }

  async function demoLogin(role: StaffRole) {
    setError(null);
    setFieldErrors({});
    setPending(role);
    try {
      await apiFetch("/api/auth/demo", { method: "POST", body: JSON.stringify({ role }) });
      window.location.assign(HOME[role]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  function fillSandbox(creds: { email: string; password: string }) {
    setError(null);
    setFieldErrors({});
    setEmail(creds.email);
    setPassword(creds.password);
  }

  const busy = pending !== null;

  return (
    <div className="mx-auto w-full max-w-md">
      <Link href="/" aria-label="TalentDesk home" className="mb-6 flex justify-center text-white">
        <Wordmark />
      </Link>

      <div className="rounded-xl border border-line border-t-[3px] border-t-brass bg-surface p-7 shadow-lift">
        <div className="flex size-10 items-center justify-center rounded-lg bg-info-bg text-link ring-1 ring-inset ring-info/25">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl font-medium tracking-tight text-ink">Staff login</h1>
        <p className="mt-1 text-sm text-muted">
          Recruiters manage roles and the pipeline. Hiring managers review shortlisted candidates.
        </p>

        {demoAvailable && (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Button
                onClick={() => demoLogin("recruiter")}
                loading={pending === "recruiter"}
                disabled={busy}
                className="h-full flex-col py-3"
              >
                {pending !== "recruiter" && <UsersRound className="size-5" aria-hidden />}
                One-Click Demo Recruiter
              </Button>
              <Button
                onClick={() => demoLogin("hiring_manager")}
                loading={pending === "hiring_manager"}
                disabled={busy}
                variant="secondary"
                className="h-full flex-col py-3"
              >
                {pending !== "hiring_manager" && <ClipboardCheck className="size-5" aria-hidden />}
                One-Click Demo Hiring Manager
              </Button>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-fog">
              <span className="h-px flex-1 bg-line" />
              or sign in with email
              <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={onSubmit} noValidate className={`space-y-4 ${demoAvailable ? "" : "mt-5"}`}>
          {error && Object.keys(fieldErrors).length === 0 && <ErrorAlert message={error} />}
          <Field label="Email" htmlFor="email" error={fieldErrors.email}>
            <input
              id="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
              className={inputClass}
            />
          </Field>
          <Field label="Password" htmlFor="password" error={fieldErrors.password}>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              className={inputClass}
            />
          </Field>
          <Button type="submit" variant="secondary" loading={pending === "form"} disabled={busy} className="w-full">
            Sign in
          </Button>
        </form>
      </div>

      {reviewerAccess && (
        <section
          aria-labelledby="reviewer-access-title"
          className="mt-4 rounded-xl border border-line border-t-[3px] border-t-brass bg-alt p-5 shadow-card"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-brass-text" aria-hidden />
            <h2
              id="reviewer-access-title"
              className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brass-text"
            >
              Reviewer Sandbox Access
            </h2>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            Two sandbox accounts with sample roles and applications. Pick one to fill the form, then sign in.
          </p>
          <dl className="mt-4 space-y-3 rounded-lg border border-line bg-surface p-3 text-sm">
            <div>
              <dt className="font-mono text-[10px] font-medium uppercase tracking-widest text-muted">Recruiter</dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-ink">{reviewerAccess.recruiterEmail}</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] font-medium uppercase tracking-widest text-muted">Hiring manager</dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-ink">{reviewerAccess.managerEmail}</dd>
            </div>
            <div className="border-t border-line pt-3">
              <dt className="font-mono text-[10px] font-medium uppercase tracking-widest text-muted">Shared password</dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-ink">{reviewerAccess.password}</dd>
            </div>
          </dl>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => fillSandbox({ email: reviewerAccess.recruiterEmail, password: reviewerAccess.password })}
            >
              <UsersRound className="size-3.5" aria-hidden />
              Use Recruiter
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => fillSandbox({ email: reviewerAccess.managerEmail, password: reviewerAccess.password })}
            >
              <ClipboardCheck className="size-3.5" aria-hidden />
              Use Hiring Manager
            </Button>
          </div>
        </section>
      )}

      <p className="mt-4 text-center text-sm text-white/70">
        <Link href="/" className="transition-colors hover:text-white focus-visible:outline-brass">
          ← Back to careers
        </Link>
      </p>
    </div>
  );
}
