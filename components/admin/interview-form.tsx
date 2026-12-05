"use client";

import { useId, useState, type FormEvent } from "react";
import { ClientApiError, errorMessage } from "@/lib/client";
import { INTERVIEW_FORMAT_LABELS, INTERVIEW_FORMATS, type InterviewDetails, type InterviewFormat } from "@/lib/types";
import { Button, ErrorAlert, Field, Modal, inputClass } from "../ui";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// The value a datetime-local input expects: local time, no timezone.
function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface Props {
  candidateName: string;
  // Prefills the form when rescheduling.
  initial?: Partial<InterviewDetails> | null;
  defaultInterviewer?: string | null;
  // Rejects with the server's error so it can be shown inside the form.
  onSubmit: (interview: InterviewDetails) => Promise<void>;
  onClose: () => void;
}

export function InterviewScheduleModal({ candidateName, initial, defaultInterviewer, onSubmit, onClose }: Props) {
  const id = useId();
  const [when, setWhen] = useState(initial?.scheduled_at ? toLocalInput(new Date(initial.scheduled_at)) : "");
  const [format, setFormat] = useState<InterviewFormat>(initial?.format ?? "video");
  const [interviewer, setInterviewer] = useState(initial?.interviewer_email ?? defaultInterviewer ?? "");
  const [link, setLink] = useState(initial?.meeting_link ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const time = new Date(when);
    if (!when || Number.isNaN(time.getTime())) {
      setFieldErrors({ scheduled_at: "Pick a date and time" });
      return;
    }
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await onSubmit({
        scheduled_at: time.toISOString(),
        format,
        interviewer_email: interviewer.trim(),
        meeting_link: link.trim() || null,
        notes: notes.trim() || null,
      });
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) {
        setFieldErrors(
          Object.fromEntries(Object.entries(e.fields).map(([key, message]) => [key.replace(/^interview\./, ""), message])),
        );
      }
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <Modal title="Schedule interview" onClose={saving ? () => {} : onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
        <p className="text-sm text-slate-600">
          Book the interview with <span className="font-medium text-slate-900">{candidateName}</span>. The time, format,
          link and notes below are shared with the candidate.
        </p>
        {error && <ErrorAlert message={error} />}

        <Field label="Date and time" htmlFor={`${id}-when`} error={fieldErrors.scheduled_at} hint="Shown in your local timezone.">
          <input
            id={`${id}-when`}
            type="datetime-local"
            required
            min={toLocalInput(new Date())}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            aria-invalid={Boolean(fieldErrors.scheduled_at)}
            className={inputClass}
          />
        </Field>

        <Field label="Format" htmlFor={`${id}-format`} error={fieldErrors.format}>
          <select
            id={`${id}-format`}
            value={format}
            onChange={(e) => setFormat(e.target.value as InterviewFormat)}
            className={inputClass}
          >
            {INTERVIEW_FORMATS.map((f) => (
              <option key={f} value={f}>
                {INTERVIEW_FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Interviewer email"
          htmlFor={`${id}-interviewer`}
          error={fieldErrors.interviewer_email}
          hint="Emailed the details when delivery is configured. Not shown to the candidate."
        >
          <input
            id={`${id}-interviewer`}
            type="email"
            required
            value={interviewer}
            onChange={(e) => setInterviewer(e.target.value)}
            aria-invalid={Boolean(fieldErrors.interviewer_email)}
            className={inputClass}
          />
        </Field>

        <Field label="Meeting link" htmlFor={`${id}-link`} error={fieldErrors.meeting_link}>
          <input
            id={`${id}-link`}
            type="url"
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            aria-invalid={Boolean(fieldErrors.meeting_link)}
            className={inputClass}
          />
        </Field>

        <Field label="Notes for the candidate" htmlFor={`${id}-notes`} error={fieldErrors.notes}>
          <textarea
            id={`${id}-notes`}
            rows={3}
            maxLength={1000}
            placeholder="Office address, who they will meet, what to prepare…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save interview
          </Button>
        </div>
      </form>
    </Modal>
  );
}
