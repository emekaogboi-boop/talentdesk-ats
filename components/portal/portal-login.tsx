"use client";

import { KeyRound, Mail, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch, ClientApiError, errorMessage } from "@/lib/client";
import type { CandidateOtpRequestPayload, CandidateSessionPayload } from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass } from "../ui";

type Step = "email" | "code";
type Pending = "email" | "code" | "demo" | null;

// Email, then the 6-digit code we send to it. Used by both the portal and the status page.
export function PortalLogin({
  demoAvailable,
  onSignedIn,
  title = "Sign in to your portal",
}: {
  demoAvailable: boolean;
  onSignedIn: () => Promise<void>;
  title?: string;
}) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  function fail(e: unknown) {
    if (e instanceof ClientApiError && e.fields) setFieldErrors(e.fields);
    else setError(errorMessage(e));
    setPending(null);
  }

  function begin(source: Exclude<Pending, null>) {
    setError(null);
    setNotice(null);
    setFieldErrors({});
    setPending(source);
  }

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    begin("email");
    try {
      const payload: CandidateOtpRequestPayload = { email };
      await apiFetch("/api/portal/otp", { method: "POST", body: JSON.stringify(payload) });
      setStep("code");
      setCode("");
      setNotice("If that email has an application, a 6-digit code is on its way. It expires in 10 minutes.");
      setPending(null);
    } catch (e) {
      fail(e);
    }
  }

  async function submit(payload: CandidateSessionPayload, source: "code" | "demo") {
    begin(source);
    try {
      await apiFetch("/api/portal/session", { method: "POST", body: JSON.stringify(payload) });
      await onSignedIn();
    } catch (e) {
      fail(e);
    }
  }

  function onVerify(event: FormEvent) {
    event.preventDefault();
    void submit({ email, code }, "code");
  }

  const busy = pending !== null;

  return (
    <div className="rounded-xl border border-t-2 border-slate-200 border-t-indigo-500 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold tracking-tight text-slate-950">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">
        {step === "email"
          ? "Enter the email address you applied with and we'll send you a one-time code."
          : `Enter the 6-digit code sent to ${email}.`}
      </p>

      {demoAvailable && step === "email" && (
        <>
          <Button onClick={() => void submit({ demo: true }, "demo")} loading={pending === "demo"} disabled={busy} className="mt-5 w-full py-2.5">
            {pending !== "demo" && <Sparkles className="size-4" aria-hidden />}
            One-Click Demo Candidate Login
          </Button>
          <p className="mt-2 text-center text-xs text-slate-500">
            Opens a sample candidate (Maya Chen) with three applications at different stages. Demo mode only.
          </p>
          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            or sign in with your email
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}

      {step === "email" ? (
        <form onSubmit={(event) => void requestCode(event)} noValidate className={demoAvailable ? "" : "mt-5"}>
          {error && (
            <div className="mb-4">
              <ErrorAlert message={error} />
            </div>
          )}
          <Field label="Email" htmlFor="portal-email" error={fieldErrors.email}>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
              <input
                id="portal-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "portal-email-error" : undefined}
                className={`${inputClass} pl-9`}
              />
            </div>
          </Field>
          <Button type="submit" variant={demoAvailable ? "secondary" : "primary"} loading={pending === "email"} disabled={busy} className="mt-4 w-full">
            Email me a code
          </Button>
        </form>
      ) : (
        <form onSubmit={onVerify} noValidate className="mt-5">
          {notice && <p className="mb-4 rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">{notice}</p>}
          {error && (
            <div className="mb-4">
              <ErrorAlert message={error} />
            </div>
          )}
          <Field label="6-digit code" htmlFor="portal-code" error={fieldErrors.code}>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
              <input
                id="portal-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(fieldErrors.code)}
                aria-describedby={fieldErrors.code ? "portal-code-error" : undefined}
                className={`${inputClass} pl-9 tracking-[0.3em]`}
              />
            </div>
          </Field>
          <Button type="submit" loading={pending === "code"} disabled={busy || code.length !== 6} className="mt-4 w-full">
            Verify and sign in
          </Button>
          <div className="mt-3 flex items-center justify-between text-sm">
            <button type="button" disabled={busy} onClick={() => void requestCode()} className="font-medium text-indigo-700 hover:underline disabled:opacity-50">
              Send a new code
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep("email");
                setError(null);
                setNotice(null);
                setFieldErrors({});
              }}
              className="text-slate-500 hover:underline disabled:opacity-50"
            >
              Use a different email
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
