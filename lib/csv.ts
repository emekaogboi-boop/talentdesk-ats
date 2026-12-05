import { APPLICATION_STATUS_LABELS } from "./client";
import { INTERVIEW_FORMAT_LABELS, RECOMMENDATION_LABELS } from "./types";
import type { ApplicationWithJob } from "./types";

type Cell = string | number | null | undefined;

// Spreadsheet apps run cells that start with these characters as formulas.
const FORMULA_START_RE = /^[=+\-@\t\r]/;

export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (FORMULA_START_RE.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  // The byte order mark makes Excel read the file as UTF-8.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

const APPLICANT_HEADERS = [
  "Name",
  "Email",
  "Phone",
  "Location",
  "Role",
  "Department",
  "Stage",
  "Applied",
  "Last updated",
  "Skills",
  "Manager rating",
  "Recommendation",
  "Scorecards",
  "Interview time",
  "Interview format",
  "Interviewer",
] as const;

// Recruiter notes stay out of the export so the file is safe to share with the wider hiring team.
export function applicantsToCsv(applications: readonly ApplicationWithJob[]): string {
  return toCsv(
    APPLICANT_HEADERS,
    applications.map((a) => [
      a.full_name,
      a.email,
      a.phone,
      a.location,
      a.job.title,
      a.job.department,
      APPLICATION_STATUS_LABELS[a.status],
      a.created_at,
      a.updated_at,
      a.skills_summary,
      a.scorecard_average,
      a.scorecard_recommendation ? RECOMMENDATION_LABELS[a.scorecard_recommendation] : null,
      a.scorecard_count,
      a.interview_at,
      a.interview_format ? INTERVIEW_FORMAT_LABELS[a.interview_format] : null,
      a.interviewer_email,
    ]),
  );
}
