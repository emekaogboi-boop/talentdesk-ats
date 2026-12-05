import { formatFileSize } from "./client";
import { averageRating } from "./pipeline";
import { MAX_COMPARE_CANDIDATES } from "./types";
import type { ApplicationDetail, ApplicationStatus, Recommendation, Scorecard } from "./types";

export interface ComparisonScorecard {
  reviewer: string;
  technical: number;
  communication: number;
  problem_solving: number;
  average: number;
  recommendation: Recommendation;
  summary: string;
}

export interface ComparisonColumn {
  id: string;
  name: string;
  email: string;
  role: string;
  stage: ApplicationStatus;
  applied_at: string;
  qualifications: { label: string; value: string }[];
  resume: {
    file: string | null;
    links: { label: string; href: string }[];
    cover_note: string | null;
  };
  scorecards: ComparisonScorecard[];
  average_rating: number | null;
  // True for the column with the highest manager rating. A tie highlights nobody.
  top_rated: boolean;
}

const COVER_NOTE_LIMIT = 180;

function excerpt(text: string | null): string | null {
  if (!text) return null;
  return text.length > COVER_NOTE_LIMIT ? `${text.slice(0, COVER_NOTE_LIMIT).trimEnd()}…` : text;
}

function toComparisonScorecard(card: Scorecard): ComparisonScorecard {
  return {
    reviewer: card.reviewer_name,
    technical: card.technical,
    communication: card.communication,
    problem_solving: card.problem_solving,
    average: averageRating([card]) as number,
    recommendation: card.recommendation,
    summary: card.summary,
  };
}

// Lines the candidates up for the side-by-side view. Compares two or three applicants at a time.
export function buildComparison(details: readonly ApplicationDetail[]): ComparisonColumn[] {
  if (details.length > MAX_COMPARE_CANDIDATES) {
    throw new RangeError(`At most ${MAX_COMPARE_CANDIDATES} applicants can be compared at once`);
  }

  const columns = details.map(({ application: app, scorecards }): ComparisonColumn => {
    const qualifications = [
      ["Skills", app.skills_summary],
      ["Location", app.location],
      ["Available from", app.availability],
      ["Work authorization", app.work_authorization],
      ["Work setup", app.work_setup_answer],
    ].flatMap(([label, value]) => (value ? [{ label: label as string, value }] : []));

    const links = [
      app.resume_url ? { label: "Resume link", href: app.resume_url } : null,
      app.linkedin_url ? { label: "LinkedIn", href: app.linkedin_url } : null,
      app.github_url ? { label: "GitHub / Portfolio", href: app.github_url } : null,
    ].filter((link) => link !== null);

    return {
      id: app.id,
      name: app.full_name,
      email: app.email,
      role: app.job.title,
      stage: app.status,
      applied_at: app.created_at,
      qualifications,
      resume: {
        file: app.resume_path
          ? `${app.resume_filename ?? "resume.pdf"}${app.resume_size === null ? "" : ` (${formatFileSize(app.resume_size)})`}`
          : null,
        links,
        cover_note: excerpt(app.cover_letter),
      },
      scorecards: scorecards.map(toComparisonScorecard),
      average_rating: averageRating(scorecards),
      top_rated: false,
    };
  });

  const rated = columns.filter((c) => c.average_rating !== null);
  const best = Math.max(...rated.map((c) => c.average_rating as number));
  const leaders = rated.filter((c) => c.average_rating === best);
  if (leaders.length === 1 && rated.length > 1) leaders[0].top_rated = true;
  return columns;
}
