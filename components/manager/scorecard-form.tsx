"use client";

import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ClientApiError, errorMessage } from "@/lib/client";
import {
  RECOMMENDATIONS,
  RECOMMENDATION_LABELS,
  SCORECARD_CRITERIA,
  type Recommendation,
  type Scorecard,
  type ScorecardCriterion,
  type ScorecardPayload,
  type ScorecardResponse,
} from "@/lib/types";
import { useAdminFetch } from "../admin/use-admin-fetch";
import { Button, ErrorAlert, inputClass } from "../ui";

const RECOMMENDATION_TONES: Record<Recommendation, string> = {
  strong_hire: "peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-800",
  hire: "peer-checked:border-teal-600 peer-checked:bg-teal-50 peer-checked:text-teal-800",
  no_hire: "peer-checked:border-red-600 peer-checked:bg-red-50 peer-checked:text-red-800",
};

interface Props {
  applicationId: string;
  candidateName: string;
  existing: Scorecard | null;
  onSaved: (card: Scorecard) => void;
}

export function ScorecardForm({ applicationId, candidateName, existing, onSaved }: Props) {
  const adminFetch = useAdminFetch();
  const [ratings, setRatings] = useState<Partial<Record<ScorecardCriterion, number>>>({
    technical: existing?.technical,
    communication: existing?.communication,
    problem_solving: existing?.problem_solving,
  });
  const [recommendation, setRecommendation] = useState<Recommendation | null>(existing?.recommendation ?? null);
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);

    const missing: Record<string, string> = {};
    for (const { key } of SCORECARD_CRITERIA) if (!ratings[key]) missing[key] = "Choose a rating from 1 to 5";
    if (!recommendation) missing.recommendation = "Choose a recommendation";
    if (summary.trim().length < 10) missing.summary = "Add a short summary (at least 10 characters)";
    setFieldErrors(missing);
    if (Object.keys(missing).length > 0 || !recommendation) return;

    const payload: ScorecardPayload = {
      technical: ratings.technical ?? 0,
      communication: ratings.communication ?? 0,
      problem_solving: ratings.problem_solving ?? 0,
      recommendation,
      summary,
    };
    setSaving(true);
    try {
      const res = await adminFetch<ScorecardResponse>(`/api/manager/applications/${applicationId}/scorecard`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setSaved(true);
      onSaved(res.data);
    } catch (e) {
      if (e instanceof ClientApiError && e.fields) setFieldErrors(e.fields);
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label={`Scorecard for ${candidateName}`} className="space-y-5">
      {error && <ErrorAlert message={error} />}

      {SCORECARD_CRITERIA.map(({ key, label }) => (
        <fieldset key={key}>
          <legend className="mb-1.5 text-sm font-medium text-slate-800">{label}</legend>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex-1">
                <input
                  type="radio"
                  name={`rating-${applicationId}-${key}`}
                  value={n}
                  checked={ratings[key] === n}
                  onChange={() => {
                    setSaved(false);
                    setRatings((r) => ({ ...r, [key]: n }));
                  }}
                  className="peer sr-only"
                />
                <span className="flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 peer-checked:border-indigo-600 peer-checked:bg-indigo-600 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600">
                  {n}
                </span>
              </label>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>1 = well below the bar</span>
            <span>5 = exceptional</span>
          </div>
          {fieldErrors[key] && <p className="mt-1 text-xs text-red-600">{fieldErrors[key]}</p>}
        </fieldset>
      ))}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-800">Recommendation</legend>
        <div className="grid grid-cols-3 gap-2">
          {RECOMMENDATIONS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name={`recommendation-${applicationId}`}
                value={value}
                checked={recommendation === value}
                onChange={() => {
                  setSaved(false);
                  setRecommendation(value);
                }}
                className="peer sr-only"
              />
              <span
                className={`flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-center text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600 ${RECOMMENDATION_TONES[value]}`}
              >
                {RECOMMENDATION_LABELS[value]}
              </span>
            </label>
          ))}
        </div>
        {fieldErrors.recommendation && <p className="mt-1 text-xs text-red-600">{fieldErrors.recommendation}</p>}
      </fieldset>

      <div>
        <label htmlFor={`summary-${applicationId}`} className="mb-1.5 block text-sm font-medium text-slate-800">
          Summary feedback
        </label>
        <textarea
          id={`summary-${applicationId}`}
          rows={5}
          maxLength={3000}
          value={summary}
          onChange={(e) => {
            setSaved(false);
            setSummary(e.target.value);
          }}
          placeholder="What stood out, what worries you, and why you landed on this recommendation."
          aria-invalid={Boolean(fieldErrors.summary)}
          className={inputClass}
        />
        {fieldErrors.summary && <p className="mt-1 text-xs text-red-600">{fieldErrors.summary}</p>}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm text-emerald-700">
          {saved ? "Saved. Your recruiter can see this now." : ""}
        </p>
        <Button type="submit" loading={saving}>
          {!saving && <Save className="size-4" aria-hidden />}
          {existing ? "Update scorecard" : "Submit scorecard"}
        </Button>
      </div>
    </form>
  );
}
