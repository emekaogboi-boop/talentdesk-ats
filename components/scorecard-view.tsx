import { RECOMMENDATION_LABELS, SCORECARD_CRITERIA, type Recommendation, type Scorecard } from "@/lib/types";
import { formatDate } from "@/lib/client";

const RECOMMENDATION_STYLES: Record<Recommendation, string> = {
  strong_hire: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  hire: "bg-teal-50 text-teal-700 ring-teal-600/20",
  no_hire: "bg-red-50 text-red-700 ring-red-600/20",
};

export function RecommendationBadge({ value }: { value: Recommendation }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${RECOMMENDATION_STYLES[value]}`}
    >
      {RECOMMENDATION_LABELS[value]}
    </span>
  );
}

export function RatingDots({ value, label }: { value: number; label: string }) {
  return (
    <span role="img" aria-label={`${label}: ${value} out of 5`} className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`size-2.5 rounded-full ${n <= value ? "bg-indigo-600" : "bg-slate-200"}`} />
      ))}
    </span>
  );
}

export function ScorecardView({ card, showReviewer = true }: { card: Scorecard; showReviewer?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showReviewer ? (
          <p className="text-sm font-medium text-slate-900">
            {card.reviewer_name}
            <span className="ml-2 text-xs font-normal text-slate-500">{formatDate(card.updated_at)}</span>
          </p>
        ) : (
          <p className="text-xs text-slate-500">Submitted {formatDate(card.updated_at)}</p>
        )}
        <RecommendationBadge value={card.recommendation} />
      </div>
      <dl className="mt-3 space-y-1.5">
        {SCORECARD_CRITERIA.map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-slate-600">{label}</dt>
            <dd className="flex items-center gap-2">
              <RatingDots value={card[key]} label={label} />
              <span className="w-6 text-right font-medium tabular-nums text-slate-900">{card[key]}/5</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{card.summary}</p>
    </div>
  );
}
