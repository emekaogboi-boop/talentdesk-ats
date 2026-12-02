"use client";

import { Check, CheckCircle2, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { apiFetch, ClientApiError, errorMessage, formatFileSize } from "@/lib/client";
import type { CreateApplicationResponse, Job } from "@/lib/types";
import { ResumeDropzone } from "./resume-dropzone";
import { Button, ErrorAlert, Field, inputClass, buttonClass } from "./ui";

interface FormState {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  skills_summary: string;
  availability: string;
  work_authorization: string;
  work_setup_answer: string;
  cover_letter: string;
}

const EMPTY_FORM: FormState = {
  full_name: "",
  email: "",
  phone: "",
  location: "",
  linkedin_url: "",
  github_url: "",
  skills_summary: "",
  availability: "",
  work_authorization: "",
  work_setup_answer: "",
  cover_letter: "",
};

const STEPS = ["About you", "Resume", "Questions", "Review"] as const;
const LAST_STEP = STEPS.length - 1;

const STEP_FIELDS: (keyof FormState | "resume")[][] = [
  ["full_name", "email", "phone", "location", "linkedin_url", "github_url"],
  ["resume", "skills_summary"],
  ["availability", "work_authorization", "work_setup_answer", "cover_letter"],
  [],
];

const AVAILABILITY_OPTIONS = ["Right away", "Within 2 weeks", "Within a month", "In 2 to 3 months", "More than 3 months"];
const AUTHORIZATION_OPTIONS = ["Yes, no sponsorship needed", "Yes, but I'd need sponsorship later", "No"];
const SETUP_OPTIONS = ["Yes, I live nearby", "Yes, I'd relocate", "No"];

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9][0-9\s().-]*$/;

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isValidUrl(value: string): boolean {
  try {
    const { hostname } = new URL(value);
    return hostname.includes(".");
  } catch {
    return false;
  }
}

function setupQuestion(job: Job): { label: string; choices: boolean } {
  if (job.work_mode === "remote") return { label: "Which time zone will you work from?", choices: false };
  const mode = job.work_mode === "hybrid" ? "hybrid" : "on-site";
  const ask = job.work_mode === "hybrid" ? "Can you come in a few days each week?" : "Can you work from there?";
  return { label: `This role is ${mode} in ${job.location}. ${ask}`, choices: true };
}

function validateStep(step: number, form: FormState, resume: File | null, job: Job): Record<string, string> {
  const errors: Record<string, string> = {};
  if (step === 0) {
    if (form.full_name.trim().length < 2) errors.full_name = "Enter your full name";
    if (!EMAIL_RE.test(form.email.trim())) errors.email = "Enter a valid email address";
    const digits = form.phone.replace(/\D/g, "");
    if (!PHONE_RE.test(form.phone.trim()) || digits.length < 7) errors.phone = "Enter a valid phone number";
    if (!form.location.trim()) errors.location = "Tell us where you're based";
    for (const key of ["linkedin_url", "github_url"] as const) {
      const url = normalizeUrl(form[key]);
      if (url && !isValidUrl(url)) errors[key] = "That doesn't look like a valid link";
    }
  }
  if (step === 1) {
    if (!resume) errors.resume = "Attach your resume to continue";
    if (form.skills_summary.trim().length < 20) errors.skills_summary = "Add a couple of sentences (at least 20 characters)";
  }
  if (step === 2) {
    if (!form.availability) errors.availability = "Pick one";
    if (!form.work_authorization) errors.work_authorization = "Pick one";
    if (!form.work_setup_answer.trim()) {
      errors.work_setup_answer = job.work_mode === "remote" ? "Enter a time zone" : "Pick one";
    }
  }
  return errors;
}

function RadioGroup({
  name,
  legend,
  options,
  value,
  error,
  onChange,
}: {
  name: string;
  legend: string;
  options: string[];
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-2 text-sm font-medium text-slate-700">{legend}</legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label
            key={option}
            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600/30 ${
              value === option
                ? "border-indigo-600 bg-indigo-50 text-indigo-950"
                : "border-slate-300 bg-white text-slate-800 hover:border-slate-400"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="size-4 accent-indigo-600"
            />
            {option}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${name}-error`} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function ReviewSection({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: number;
  onEdit: (step: number) => void;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-700">{title}</h4>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-indigo-700"
        >
          <Pencil className="size-3" aria-hidden />
          Edit<span className="sr-only"> {title}</span>
        </button>
      </div>
      <dl className="mt-3 space-y-3 text-sm">{children}</dl>
    </section>
  );
}

function ReviewRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words text-slate-900">{children || "—"}</dd>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className="mb-6">
      <div className="flex items-baseline justify-between text-sm">
        <p className="font-medium text-slate-900">
          Step {step + 1} of {STEPS.length}
        </p>
        <p className="text-slate-500 sm:hidden">{STEPS[step]}</p>
      </div>
      <div
        role="progressbar"
        aria-label="Application progress"
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-valuenow={step + 1}
        aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
        />
      </div>
      <ol className="mt-3 hidden grid-cols-4 gap-2 sm:grid">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={`flex items-center gap-2 text-xs font-medium ${
              index <= step ? "text-indigo-700" : "text-slate-400"
            }`}
          >
            <span
              className={`flex size-5 items-center justify-center rounded-full text-[11px] ${
                index < step
                  ? "bg-indigo-600 text-white"
                  : index === step
                    ? "border-2 border-indigo-600 text-indigo-700"
                    : "border border-slate-300"
              }`}
            >
              {index < step ? <Check className="size-3" aria-hidden /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

interface Draft {
  form: Partial<FormState>;
  step: number;
  resumeName: string | null;
}

export function ApplicationStepper({ job }: { job: Job }) {
  const draftKey = `talentdesk:draft:${job.id}`;
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [step, setStep] = useState(0);
  const [resume, setResume] = useState<File | null>(null);
  const [lostResumeName, setLostResumeName] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [restored, setRestored] = useState(false);
  const [saved, setSaved] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const didMount = useRef(false);

  // Restore any saved draft once, after hydration.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Draft;
        setForm({ ...EMPTY_FORM, ...draft.form });
        setStep(Math.min(Math.max(Number(draft.step) || 0, 0), LAST_STEP));
        setLostResumeName(draft.resumeName ?? null);
        setRestored(true);
      }
    } catch {
      // Corrupt or blocked storage just means we start fresh.
    }
    setDraftLoaded(true);
  }, [draftKey]);

  // Auto-save the draft shortly after the last change. Files can't be stored, only their name.
  useEffect(() => {
    if (!draftLoaded || submitted) return;
    const timer = setTimeout(() => {
      const dirty = step > 0 || Object.values(form).some(Boolean) || resume !== null;
      if (!dirty) return;
      const draft: Draft = { form, step, resumeName: resume?.name ?? lostResumeName };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [draftLoaded, submitted, form, step, resume, lostResumeName, draftKey]);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };
  const choose = (key: keyof FormState) => (value: string) => set(key)({ target: { value } });

  function changeResume(file: File | null) {
    setResume(file);
    if (file) {
      setLostResumeName(null);
      setFieldErrors((prev) => ({ ...prev, resume: "" }));
    }
  }

  function startOver() {
    window.localStorage.removeItem(draftKey);
    setForm(EMPTY_FORM);
    setResume(null);
    setLostResumeName(null);
    setFieldErrors({});
    setFormError(null);
    setRestored(false);
    setSaved(false);
    setStep(0);
  }

  function goTo(next: number) {
    setFormError(null);
    setStep(next);
  }

  function advance() {
    const errors = validateStep(step, form, resume, job);
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) goTo(step + 1);
  }

  async function submit() {
    // Re-check everything: a restored draft may be missing the resume file.
    for (let s = 0; s < LAST_STEP; s++) {
      const errors = validateStep(s, form, resume, job);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        goTo(s);
        return;
      }
    }

    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    const body = new FormData();
    body.set("job_id", job.id);
    const values: Record<string, string> = {
      ...form,
      linkedin_url: normalizeUrl(form.linkedin_url),
      github_url: normalizeUrl(form.github_url),
    };
    for (const [key, value] of Object.entries(values)) {
      if (value.trim()) body.set(key, value);
    }
    if (resume) body.set("resume", resume);

    try {
      await apiFetch<CreateApplicationResponse>("/api/applications", { method: "POST", body });
      window.localStorage.removeItem(draftKey);
      setSubmitted(true);
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) {
        const failing = STEP_FIELDS.findIndex((fields) => fields.some((field) => e.fields?.[field]));
        if (failing >= 0) {
          setFieldErrors(e.fields);
          setStep(failing);
        }
      }
      setFormError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < LAST_STEP) advance();
    else void submit();
  }

  if (submitted) {
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto size-8 text-emerald-600" aria-hidden />
        <h3 className="mt-3 text-base font-semibold text-slate-900">Application sent</h3>
        <p className="mt-1 text-sm text-slate-600">
          Thanks for applying to {job.title}. You can follow your progress any time with your email address.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/status" className={buttonClass("primary")}>
            Check application status
          </Link>
          <Link href="/" className={buttonClass("secondary")}>
            Browse more roles
          </Link>
        </div>
      </div>
    );
  }

  const describedBy = (key: string) => (fieldErrors[key] ? `${key}-error` : undefined);
  const textField = (
    key: keyof FormState,
    label: string,
    props: { type?: string; autoComplete?: string; placeholder?: string; inputMode?: "tel" | "url" | "email" } = {},
  ) => (
    <Field label={label} htmlFor={key} error={fieldErrors[key]}>
      <input
        id={key}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={Boolean(fieldErrors[key])}
        aria-describedby={describedBy(key)}
        className={inputClass}
        {...props}
      />
    </Field>
  );
  const setup = setupQuestion(job);
  const hasFieldErrors = Object.values(fieldErrors).some(Boolean);

  return (
    <form onSubmit={onSubmit} noValidate>
      <Progress step={step} />

      {restored && (
        <p className="mb-4 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
          We restored your saved draft.{" "}
          <button type="button" onClick={startOver} className="font-medium underline underline-offset-2">
            Start over
          </button>
        </p>
      )}

      <h3 ref={headingRef} tabIndex={-1} className="mb-4 text-lg font-semibold tracking-tight text-slate-950 focus:outline-none">
        {["Tell us about you", "Your resume", "A few quick questions", "Check and send"][step]}
      </h3>

      {formError && !hasFieldErrors && (
        <div className="mb-4">
          <ErrorAlert message={formError} />
        </div>
      )}
      {formError && hasFieldErrors && (
        <div className="mb-4">
          <ErrorAlert message="Fix the highlighted fields and try again." />
        </div>
      )}

      {step === 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">{textField("full_name", "Full name", { autoComplete: "name" })}</div>
          {textField("email", "Email", { type: "email", autoComplete: "email", inputMode: "email" })}
          {textField("phone", "Phone", { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: "+1 555 010 0199" })}
          <div className="sm:col-span-2">
            {textField("location", "Where are you based?", { autoComplete: "address-level2", placeholder: "City, country" })}
          </div>
          {textField("linkedin_url", "LinkedIn (optional)", { inputMode: "url", placeholder: "linkedin.com/in/you" })}
          {textField("github_url", "GitHub or portfolio (optional)", { inputMode: "url", placeholder: "github.com/you" })}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <ResumeDropzone file={resume} onChange={changeResume} error={fieldErrors.resume} />
          {!resume && lostResumeName && (
            <p className="text-xs text-slate-500">
              Your draft had <span className="font-medium">{lostResumeName}</span>. Browsers can&apos;t keep files between
              visits, so please attach it again.
            </p>
          )}
          <Field
            label="Skills and experience"
            htmlFor="skills_summary"
            error={fieldErrors.skills_summary}
            hint="What you're good at and what you've built. A short paragraph works."
          >
            <textarea
              id="skills_summary"
              rows={6}
              maxLength={2000}
              value={form.skills_summary}
              onChange={set("skills_summary")}
              aria-invalid={Boolean(fieldErrors.skills_summary)}
              aria-describedby={describedBy("skills_summary")}
              className={inputClass}
            />
          </Field>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <RadioGroup
            name="availability"
            legend="When can you start?"
            options={AVAILABILITY_OPTIONS}
            value={form.availability}
            error={fieldErrors.availability}
            onChange={choose("availability")}
          />
          <RadioGroup
            name="work_authorization"
            legend={`Are you allowed to work in ${job.location}?`}
            options={AUTHORIZATION_OPTIONS}
            value={form.work_authorization}
            error={fieldErrors.work_authorization}
            onChange={choose("work_authorization")}
          />
          {setup.choices ? (
            <RadioGroup
              name="work_setup_answer"
              legend={setup.label}
              options={SETUP_OPTIONS}
              value={form.work_setup_answer}
              error={fieldErrors.work_setup_answer}
              onChange={choose("work_setup_answer")}
            />
          ) : (
            <Field label={setup.label} htmlFor="work_setup_answer" error={fieldErrors.work_setup_answer}>
              <input
                id="work_setup_answer"
                value={form.work_setup_answer}
                onChange={set("work_setup_answer")}
                maxLength={200}
                placeholder="For example, GMT+1"
                aria-invalid={Boolean(fieldErrors.work_setup_answer)}
                aria-describedby={describedBy("work_setup_answer")}
                className={inputClass}
              />
            </Field>
          )}
          <Field
            label="Cover note (optional)"
            htmlFor="cover_letter"
            error={fieldErrors.cover_letter}
            hint={`A few lines is plenty. What would you want to work on first as ${job.title}?`}
          >
            <textarea
              id="cover_letter"
              rows={5}
              maxLength={5000}
              value={form.cover_letter}
              onChange={set("cover_letter")}
              aria-invalid={Boolean(fieldErrors.cover_letter)}
              aria-describedby={describedBy("cover_letter")}
              className={inputClass}
            />
          </Field>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <ReviewSection title="About you" step={0} onEdit={goTo}>
            <ReviewRow label="Name">{form.full_name.trim()}</ReviewRow>
            <ReviewRow label="Email">{form.email.trim()}</ReviewRow>
            <ReviewRow label="Phone">{form.phone.trim()}</ReviewRow>
            <ReviewRow label="Location">{form.location.trim()}</ReviewRow>
            {form.linkedin_url.trim() && <ReviewRow label="LinkedIn">{normalizeUrl(form.linkedin_url)}</ReviewRow>}
            {form.github_url.trim() && <ReviewRow label="GitHub or portfolio">{normalizeUrl(form.github_url)}</ReviewRow>}
          </ReviewSection>
          <ReviewSection title="Resume" step={1} onEdit={goTo}>
            <ReviewRow label="File">{resume ? `${resume.name} (${formatFileSize(resume.size)})` : ""}</ReviewRow>
            <ReviewRow label="Skills and experience">{form.skills_summary.trim()}</ReviewRow>
          </ReviewSection>
          <ReviewSection title="Questions" step={2} onEdit={goTo}>
            <ReviewRow label="Start date">{form.availability}</ReviewRow>
            <ReviewRow label={`Work authorization (${job.location})`}>{form.work_authorization}</ReviewRow>
            <ReviewRow label={setup.label}>{form.work_setup_answer.trim()}</ReviewRow>
            {form.cover_letter.trim() && <ReviewRow label="Cover note">{form.cover_letter.trim()}</ReviewRow>}
          </ReviewSection>
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <Button key="back" variant="secondary" onClick={() => goTo(step - 1)} disabled={submitting}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step < LAST_STEP ? (
          <Button key="next" type="submit">
            Continue
          </Button>
        ) : (
          <Button key="send" type="submit" loading={submitting}>
            {submitting ? "Sending…" : "Submit application"}
          </Button>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-slate-500" aria-live="polite">
        {saved ? "Draft saved on this device. " : ""}
        Already applied?{" "}
        <Link href="/status" className="font-medium text-indigo-700 hover:underline">
          Check your status
        </Link>
      </p>
    </form>
  );
}
