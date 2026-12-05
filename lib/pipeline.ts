import { APPLICATION_STATUSES } from "./types";
import type { Application, ApplicationSort, SortDirection } from "./types";

export function defaultDirection(sort: ApplicationSort): SortDirection {
  return sort === "status" ? "asc" : "desc";
}

type Searchable = Pick<Application, "full_name" | "email" | "skills_summary" | "admin_notes">;

// One term, matched against name, email, skills and recruiter notes.
export function matchesSearch(app: Searchable, term: string): boolean {
  const needle = term.toLowerCase();
  return [app.full_name, app.email, app.skills_summary, app.admin_notes].some((field) =>
    field?.toLowerCase().includes(needle),
  );
}

type Sortable = Pick<Application, "status" | "created_at" | "scorecard_average">;

// Sorts by applied date, pipeline stage order (not alphabetical) or manager rating. Unrated candidates
// always come last, and ties fall back to newest applications first.
export function sortApplications<T extends Sortable>(
  apps: readonly T[],
  sort: ApplicationSort = "created_at",
  dir: SortDirection = defaultDirection(sort),
): T[] {
  const sign = dir === "asc" ? 1 : -1;
  const byDate = (a: T, b: T) => b.created_at.localeCompare(a.created_at);

  return [...apps].sort((a, b) => {
    if (sort === "created_at") return sign * a.created_at.localeCompare(b.created_at);
    if (sort === "status") {
      const diff = APPLICATION_STATUSES.indexOf(a.status) - APPLICATION_STATUSES.indexOf(b.status);
      return diff === 0 ? byDate(a, b) : sign * diff;
    }
    if (a.scorecard_average === b.scorecard_average) return byDate(a, b);
    if (a.scorecard_average === null) return 1;
    if (b.scorecard_average === null) return -1;
    return sign * (a.scorecard_average - b.scorecard_average) || byDate(a, b);
  });
}

// Mean of every criterion across the given scorecards, rounded to two places.
export function averageRating(
  cards: readonly { technical: number; communication: number; problem_solving: number }[],
): number | null {
  if (cards.length === 0) return null;
  const total = cards.reduce((sum, c) => sum + c.technical + c.communication + c.problem_solving, 0);
  return Math.round((total / (cards.length * 3)) * 100) / 100;
}
