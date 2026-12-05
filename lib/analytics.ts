import type {
  AnalyticsInput,
  ApplicationStatus,
  RecruitmentAnalytics,
  RoleProgress,
  StageAnalytics,
} from "./types";

const DAY_MS = 86_400_000;

// The main hiring path, in order. Rejected and withdrawn are exits and sit outside it.
export const PIPELINE_STAGES = [
  "new",
  "screening",
  "recruiter_review",
  "manager_review",
  "shortlisted",
  "interview_scheduled",
  "interview_completed",
  "offer_pending",
  "offer_sent",
  "hired",
] as const satisfies readonly ApplicationStatus[];

const RANK = new Map<ApplicationStatus, number>(PIPELINE_STAGES.map((stage, index) => [stage, index]));
const INTERVIEW_STAGES: readonly ApplicationStatus[] = ["interview_scheduled", "interview_completed"];
const OFFER_STAGES: readonly ApplicationStatus[] = ["offer_pending", "offer_sent"];
const EXIT_STAGES: readonly ApplicationStatus[] = ["rejected", "withdrawn"];

interface Step {
  status: ApplicationStatus;
  at: number;
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : round(part / whole, 3);
}

// Ordered stage history: the application starts as "new", then follows its recorded transitions.
// If the log is missing the current stage (a failed audit write), it is appended at the last update time.
function buildHistory(
  app: AnalyticsInput["applications"][number],
  transitions: AnalyticsInput["transitions"],
): Step[] {
  const steps: Step[] = [{ status: "new", at: Date.parse(app.created_at) }];
  for (const t of transitions) steps.push({ status: t.to_status, at: Date.parse(t.created_at) });
  steps.sort((a, b) => a.at - b.at);
  if (steps[steps.length - 1].status !== app.status) {
    steps.push({ status: app.status, at: Math.max(Date.parse(app.updated_at), steps[steps.length - 1].at) });
  }
  return steps;
}

function furthestRank(statuses: Iterable<ApplicationStatus>): number {
  let best = -1;
  for (const status of statuses) best = Math.max(best, RANK.get(status) ?? -1);
  return best;
}

function roleProgress(
  job: AnalyticsInput["jobs"][number],
  apps: AnalyticsInput["applications"],
  now: number,
): RoleProgress {
  const live = apps.filter((a) => !EXIT_STAGES.includes(a.status));
  const furthest = furthestRank(live.map((a) => a.status));
  return {
    job_id: job.id,
    title: job.title,
    department: job.department,
    days_open: job.published_at ? Math.max(0, Math.floor((now - Date.parse(job.published_at)) / DAY_MS)) : null,
    total: apps.length,
    active: live.filter((a) => a.status !== "hired").length,
    interviewing: apps.filter((a) => INTERVIEW_STAGES.includes(a.status)).length,
    offers: apps.filter((a) => OFFER_STAGES.includes(a.status)).length,
    hired: apps.filter((a) => a.status === "hired").length,
    furthest_stage: furthest === -1 ? null : PIPELINE_STAGES[furthest],
    progress_percent: furthest === -1 ? 0 : Math.round((furthest / (PIPELINE_STAGES.length - 1)) * 100),
  };
}

// Conversion counts an application as having reached every stage up to the furthest one it touched, so
// a candidate moved straight from "new" to "shortlisted" still counts as having been screened.
// Average time in stage covers finished visits plus the time so far for candidates still waiting in
// a stage that has a next step; "hired" is an end state and has no duration.
export function computeAnalytics(input: AnalyticsInput, now: Date = new Date()): RecruitmentAnalytics {
  const nowMs = now.getTime();
  const transitionsByApp = Map.groupBy(input.transitions, (t) => t.application_id);

  const reached = new Array<number>(PIPELINE_STAGES.length).fill(0);
  const current = new Array<number>(PIPELINE_STAGES.length).fill(0);
  const dayTotals = new Array<number>(PIPELINE_STAGES.length).fill(0);
  const dayVisits = new Array<number>(PIPELINE_STAGES.length).fill(0);

  for (const app of input.applications) {
    const history = buildHistory(app, transitionsByApp.get(app.id) ?? []);
    const top = furthestRank(history.map((s) => s.status));
    for (let rank = 0; rank <= top; rank++) reached[rank] += 1;

    const currentRank = RANK.get(app.status);
    if (currentRank !== undefined) current[currentRank] += 1;

    history.forEach((step, index) => {
      const rank = RANK.get(step.status);
      if (rank === undefined || step.status === "hired") return;
      const end = history[index + 1]?.at ?? nowMs;
      dayTotals[rank] += Math.max(0, end - step.at) / DAY_MS;
      dayVisits[rank] += 1;
    });
  }

  const stages: StageAnalytics[] = PIPELINE_STAGES.map((stage, rank) => ({
    stage,
    reached: reached[rank],
    current: current[rank],
    conversion_to_next: rank === PIPELINE_STAGES.length - 1 ? null : ratio(reached[rank + 1], reached[rank]),
    avg_days_in_stage: dayVisits[rank] === 0 ? null : round(dayTotals[rank] / dayVisits[rank], 1),
  }));

  const appsByJob = Map.groupBy(input.applications, (a) => a.job_id);
  const roles = input.jobs
    .filter((job) => job.status === "open")
    .map((job) => roleProgress(job, appsByJob.get(job.id) ?? [], nowMs))
    .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));

  const count = (status: ApplicationStatus) => input.applications.filter((a) => a.status === status).length;
  const hired = count("hired");

  return {
    as_of: now.toISOString(),
    total_applications: input.applications.length,
    hired,
    rejected: count("rejected"),
    withdrawn: count("withdrawn"),
    overall_conversion: ratio(hired, input.applications.length),
    stages,
    roles,
  };
}
