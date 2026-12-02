"use client";

import { Mail, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch, ClientApiError, errorMessage } from "@/lib/client";
import type { CandidateSessionPayload } from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass } from "../ui";

export function PortalLogin({
  demoAvailable,
  onSignedIn,
}: {
  demoAvailable: boolean;
  onSignedIn: () => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"form" | "demo" | null>(null);

  async function signIn(payload: CandidateSessionPayload, source: "form" | "demo") {
    setError(null);
    setEmailError(undefined);
    setPending(source);
    try {
      await apiFetch("/api/portal/session", { method: "POST", body: JSON.stringify(payload) });
      await onSignedIn();
    } catch (e) {
      if (e instanceof ClientApiError && e.fields?.email) setEmailError(e.fields.email);
      else setError(errorMessage(e));
      setPending(null);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void signIn({ email }, "form");
  }

  const busy = pending !== null;

  return (
    <div className="rounded-xl border border-t-2 border-slate-200 border-t-indigo-500 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold tracking-tight text-slate-950">Sign in to your portal</h2>
      <p className="mt-1 text-sm text-slate-500">Use the email address you applied with.</p>

      {demoAvailable && (
        <>
          <Button onClick={() => void signIn({ demo: true }, "demo")} loading={pending === "demo"} disabled={busy} className="mt-5 w-full py-2.5">
            {pending !== "demo" && <Sparkles className="size-4" aria-hidden />}
            One-Click Demo Candidate Login
          </Button>
          <p className="mt-2 text-center text-xs text-slate-500">
            Opens a sample candidate (Maya Chen) with three applications at different stages.
          </p>
          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            or sign in with your email
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} noValidate className={demoAvailable ? "" : "mt-5"}>
        {error && (
          <div className="mb-4">
            <ErrorAlert message={error} />
          </div>
        )}
        <Field label="Email" htmlFor="portal-email" error={emailError}>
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
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "portal-email-error" : undefined}
              className={`${inputClass} pl-9`}
            />
          </div>
        </Field>
        <Button type="submit" variant={demoAvailable ? "secondary" : "primary"} loading={pending === "form"} disabled={busy} className="mt-4 w-full">
          View my applications
        </Button>
      </form>
    </div>
  );
}
