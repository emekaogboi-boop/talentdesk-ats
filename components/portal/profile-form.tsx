"use client";

import { Check } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { apiFetch, ClientApiError, errorMessage, formatDate } from "@/lib/client";
import type { CandidateProfile, CandidateProfileResponse, UpdateCandidateProfilePayload } from "@/lib/types";
import { Button, ErrorAlert, Field, inputClass } from "../ui";

interface FormState {
  full_name: string;
  phone: string;
  location: string;
  skills_summary: string;
  linkedin_url: string;
  github_url: string;
  email_updates: boolean;
  sms_updates: boolean;
  talent_pool: boolean;
}

function toForm(profile: CandidateProfile): FormState {
  return {
    full_name: profile.full_name,
    phone: profile.phone ?? "",
    location: profile.location ?? "",
    skills_summary: profile.skills_summary ?? "",
    linkedin_url: profile.linkedin_url ?? "",
    github_url: profile.github_url ?? "",
    email_updates: profile.email_updates,
    sms_updates: profile.sms_updates,
    talent_pool: profile.talent_pool,
  };
}

function Toggle({
  id,
  checked,
  onChange,
  label,
  hint,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
      />
      <span>
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );
}

export function ProfileForm({
  profile,
  onSaved,
}: {
  profile: CandidateProfile;
  onSaved: (profile: CandidateProfile) => void;
}) {
  const [saved, setSaved] = useState(() => toForm(profile));
  const [form, setForm] = useState(saved);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const dirty = (Object.keys(form) as (keyof FormState)[]).some((key) => form[key] !== saved[key]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setJustSaved(false);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (form.sms_updates && !form.phone.trim()) {
      setFieldErrors({ phone: "Add a phone number to receive text updates" });
      return;
    }

    setSaving(true);
    // Empty text fields are sent as null so the saved value is cleared.
    const payload: UpdateCandidateProfilePayload = {
      full_name: form.full_name,
      phone: form.phone || null,
      location: form.location || null,
      skills_summary: form.skills_summary || null,
      linkedin_url: form.linkedin_url || null,
      github_url: form.github_url || null,
      email_updates: form.email_updates,
      sms_updates: form.sms_updates,
      talent_pool: form.talent_pool,
    };
    try {
      const res = await apiFetch<CandidateProfileResponse>("/api/portal/profile", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      const next = toForm(res.data);
      setSaved(next);
      setForm(next);
      setJustSaved(true);
      onSaved(res.data);
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) setFieldErrors(e.fields);
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const text = (key: "full_name" | "phone" | "location" | "linkedin_url" | "github_url", label: string, extra = {}) => (
    <Field label={label} htmlFor={`profile-${key}`} error={fieldErrors[key]}>
      <input
        id={`profile-${key}`}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        aria-invalid={Boolean(fieldErrors[key])}
        aria-describedby={fieldErrors[key] ? `profile-${key}-error` : undefined}
        className={inputClass}
        {...extra}
      />
    </Field>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {error && Object.keys(fieldErrors).length === 0 && <ErrorAlert message={error} />}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-950">Contact details</h2>
        <p className="mt-1 text-sm text-slate-500">Saved here so you don&apos;t have to retype them for every role.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("full_name", "Full name", { autoComplete: "name" })}
          <Field label="Email" htmlFor="profile-email" hint="This is how we match your applications, so it can't be changed here.">
            <input id="profile-email" value={profile.email} readOnly disabled className={inputClass} />
          </Field>
          {text("phone", "Phone", { type: "tel", autoComplete: "tel", placeholder: "+1 555 555 0100" })}
          {text("location", "Location", { autoComplete: "address-level2", placeholder: "City, State" })}
          {text("linkedin_url", "LinkedIn", { type: "url", placeholder: "https://www.linkedin.com/in/you" })}
          {text("github_url", "GitHub / portfolio", { type: "url", placeholder: "https://github.com/you" })}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-950">Skills summary</h2>
        <div className="mt-4">
          <Field
            label="What should recruiters know about your skills?"
            htmlFor="profile-skills"
            error={fieldErrors.skills_summary}
            hint={`${form.skills_summary.length}/2000`}
          >
            <textarea
              id="profile-skills"
              rows={4}
              value={form.skills_summary}
              onChange={(e) => set("skills_summary", e.target.value)}
              className={inputClass}
              placeholder="Core skills, tools, years of experience…"
            />
          </Field>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-950">Communication &amp; privacy</h2>
        <p className="mt-1 text-sm text-slate-500">Choose how we contact you and how long your details stay with us.</p>
        <div className="mt-4 space-y-3">
          <Toggle
            id="pref-email"
            checked={form.email_updates}
            onChange={(v) => set("email_updates", v)}
            label="Email me about my applications"
            hint="Stage changes, interview invitations and messages from the recruiting team."
          />
          <Toggle
            id="pref-sms"
            checked={form.sms_updates}
            onChange={(v) => set("sms_updates", v)}
            label="Text me for time-sensitive updates"
            hint="Interview scheduling only. Needs a phone number above."
          />
          <Toggle
            id="pref-pool"
            checked={form.talent_pool}
            onChange={(v) => set("talent_pool", v)}
            label="Keep my profile on file for future roles"
            hint="Recruiters can contact you about new openings. Turn off to be considered only for roles you applied to."
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3" aria-live="polite">
        {justSaved && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <Check className="size-4" aria-hidden />
            Saved{profile.updated_at ? ` ${formatDate(profile.updated_at)}` : ""}
          </p>
        )}
        <Button type="submit" loading={saving} disabled={!dirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
