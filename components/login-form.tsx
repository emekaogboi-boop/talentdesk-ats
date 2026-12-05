"use client";

import { Briefcase, ClipboardCheck, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch, ClientApiError, errorMessage } from "@/lib/client";
import type { LoginResponse, StaffRole } from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass } from "./ui";

const HOME: Record<StaffRole, string> = { recruiter: "/admin", hiring_manager: "/manager" };

type Pending = "form" | StaffRole | null;

export function LoginForm({ demoAvailable }: { demoAvailable: boolean }) {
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

  const busy = pending !== null;

  return (
    <div className="mx-auto w-full max-w-md">
      <Link href="/" className="mb-6 flex items-center justify-center gap-2 font-semibold tracking-tight text-white">
        <span className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-900/40">
          <Briefcase className="size-4" aria-hidden />
        </span>
        TalentDesk
      </Link>

      <div className="rounded-2xl border border-t-2 border-slate-200 border-t-indigo-500 bg-white p-7 shadow-2xl shadow-black/30">
        <div className="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-950">Staff login</h1>
        <p className="mt-1 text-sm text-slate-500">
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
                className="h-full flex-col border-violet-700 bg-violet-600 py-3 hover:bg-violet-700"
              >
                {pending !== "hiring_manager" && <ClipboardCheck className="size-5" aria-hidden />}
                One-Click Demo Hiring Manager
              </Button>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              or sign in with email
              <span className="h-px flex-1 bg-slate-200" />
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

      <p className="mt-4 text-center text-sm text-slate-400">
        <Link href="/" className="transition-colors hover:text-white">
          ← Back to careers
        </Link>
      </p>
    </div>
  );
}
