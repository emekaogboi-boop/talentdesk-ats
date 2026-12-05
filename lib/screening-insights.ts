import { INTERVIEW_QUESTIONS } from "./interview-questions";
import type { ScorecardCriterion } from "./types";

export const SCREENING_DISCLAIMER =
  "Decision-support summary for human review. It compares the wording of the submitted application with the role's listed requirements. It does not score, rank or reject candidates, and it cannot see the resume file.";

export interface ScreeningJob {
  title: string;
  requirements: readonly string[];
}

// Only fields the candidate submitted. Both the recruiter's application and the manager's candidate view fit this shape.
export interface ScreeningApplication {
  full_name: string;
  location?: string | null;
  skills_summary?: string | null;
  availability?: string | null;
  work_authorization?: string | null;
  work_setup_answer?: string | null;
  cover_letter?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  has_resume?: boolean;
}

export type RequirementStatus = "matched" | "partial" | "missing" | "unverified";

export interface Excerpt {
  field: string;
  // Verbatim from the application. `truncated` means the sentence was cut to fit.
  text: string;
  truncated: boolean;
}

export interface RequirementAssessment {
  requirement: string;
  status: RequirementStatus;
  matchedTerms: string[];
  missingTerms: string[];
  excerpts: Excerpt[];
  note: string | null;
}

export interface RoleAlignment {
  items: RequirementAssessment[];
  matched: number;
  total: number;
  hasApplicationText: boolean;
}

export interface InterviewPrompt {
  criterion: ScorecardCriterion;
  requirement: string;
  question: string;
  followUp: string;
}

export interface ApplicationBrief {
  summary: string;
  skills: string[];
  quotes: Excerpt[];
  notProvided: string[];
}

export interface ScreeningInsights {
  alignment: RoleAlignment;
  prompts: InterviewPrompt[];
  brief: ApplicationBrief;
  disclaimer: string;
}

const SOURCES = [
  { key: "skills_summary", label: "Skills" },
  { key: "cover_letter", label: "Cover note" },
  { key: "work_setup_answer", label: "Work setup" },
] as const;

// Words that appear in most requirement lines and say nothing about a specific skill.
const IGNORED_WORDS = new Set(
  (
    "a an and are as at be been by can for from has have in into is it its of on or our per that the their " +
    "they this to up we will with you your within across about over such any all each other more most " +
    "experience experienced years year yrs strong solid proven ability able knowledge understanding familiarity " +
    "familiar proficiency proficient working work skills skill excellent good great including include using use " +
    "plus preferred required relevant related demonstrated track record hands role roles ideally least minimum " +
    "e.g i.e etc should must nice bonus"
  ).split(" "),
);

const ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  "node.js": "node",
  nodejs: "node",
  "react.js": "react",
  reactjs: "react",
  "vue.js": "vue",
  vuejs: "vue",
  "next.js": "next",
  nextjs: "next",
  postgresql: "postgres",
  golang: "go",
  k8s: "kubernetes",
};

const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu;
const EXCERPT_LIMIT = 220;

function canonical(raw: string): string {
  const token = raw.toLowerCase().replace(/\.+$/, "");
  if (ALIASES[token]) return ALIASES[token];
  return token.length > 3 && token.endsWith("s") && !token.endsWith("ss") ? token.slice(0, -1) : token;
}

function tokensOf(text: string): string[] {
  return (text.match(TOKEN) ?? []).map(canonical).filter(Boolean);
}

function isUsefulKeyword(token: string): boolean {
  return token.length > 1 && !IGNORED_WORDS.has(token) && !/^\d+\+?$/.test(token);
}

function keywordsOf(requirement: string): string[] {
  return [...new Set(tokensOf(requirement).filter(isUsefulKeyword))];
}

// Names such as "React", "Node.js" or "C++" identify a skill; the ordinary words around them do not.
function specificTermsOf(requirement: string): string[] {
  const terms: string[] = [];
  for (const match of requirement.matchAll(TOKEN)) {
    const raw = match[0].replace(/\.+$/, "");
    const before = requirement.slice(0, match.index).trimEnd();
    const startsSentence = before === "" || /[.!?:;]$/.test(before);
    const named = /[+#]|\p{L}\.\p{L}/u.test(raw) || (/^\p{Lu}/u.test(raw) && !startsSentence);
    const term = canonical(raw);
    if (named && isUsefulKeyword(term)) terms.push(term);
  }
  return [...new Set(terms)];
}

function segmentsOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+|[;•]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

// Cut a long sentence to a window around the first matched word, keeping the wording unchanged.
function windowAround(segment: string, terms: ReadonlySet<string>): { text: string; truncated: boolean } {
  if (segment.length <= EXCERPT_LIMIT) return { text: segment, truncated: false };
  let hit = 0;
  for (const match of segment.matchAll(TOKEN)) {
    if (terms.has(canonical(match[0]))) {
      hit = match.index;
      break;
    }
  }
  let start = Math.max(0, hit - EXCERPT_LIMIT / 3);
  let end = Math.min(segment.length, start + EXCERPT_LIMIT);
  if (start > 0) {
    const space = segment.indexOf(" ", start);
    if (space !== -1 && space < hit) start = space + 1;
  }
  if (end < segment.length) {
    const space = segment.lastIndexOf(" ", end);
    if (space > hit) end = space;
  }
  const text = segment.slice(start, end).trim();
  return { text, truncated: start > 0 || end < segment.length };
}

function sourceTexts(application: ScreeningApplication) {
  return SOURCES.map(({ key, label }) => ({ label, text: (application[key] ?? "").trim() })).filter(
    (source) => source.text.length > 0,
  );
}

function assessRequirement(
  requirement: string,
  sources: { label: string; text: string; tokens: Set<string> }[],
): RequirementAssessment {
  const keywords = keywordsOf(requirement);
  const years = /\b\d+\s*\+?\s*(?:years?|yrs?)\b/i.test(requirement);

  if (keywords.length === 0) {
    return { requirement, status: "unverified", matchedTerms: [], missingTerms: [], excerpts: [], note: null };
  }

  const matchedTerms = keywords.filter((keyword) => sources.some((source) => source.tokens.has(keyword)));
  const specific = specificTermsOf(requirement);
  const covered =
    matchedTerms.length === keywords.length ||
    (specific.length > 0 && specific.every((term) => matchedTerms.includes(term)));
  const status: RequirementStatus = matchedTerms.length === 0 ? "missing" : covered ? "matched" : "partial";

  const termSet = new Set(matchedTerms);
  const candidates: (Excerpt & { score: number })[] = [];
  for (const source of sources) {
    for (const segment of segmentsOf(source.text)) {
      const found = new Set(tokensOf(segment).filter((token) => termSet.has(token)));
      if (found.size === 0) continue;
      candidates.push({ field: source.label, ...windowAround(segment, termSet), score: found.size });
    }
  }
  const excerpts = candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(({ field, text, truncated }) => ({ field, text, truncated }));

  return {
    requirement,
    status,
    matchedTerms,
    missingTerms: keywords.filter((keyword) => !matchedTerms.includes(keyword)),    excerpts,
    note:
      years && status !== "missing"
        ? "The application doesn't state years of experience in a way that can be checked. Confirm it in conversation."
        : null,
  };
}

export function assessRoleAlignment(job: ScreeningJob, application: ScreeningApplication): RoleAlignment {
  const sources = sourceTexts(application).map((source) => ({ ...source, tokens: new Set(tokensOf(source.text)) }));
  const items = job.requirements
    .map((requirement) => requirement.trim())
    .filter(Boolean)
    .map((requirement) => assessRequirement(requirement, sources));
  return {
    items,
    matched: items.filter((item) => item.status === "matched").length,
    total: items.length,
    hasApplicationText: sources.length > 0,
  };
}

function criterionFor(requirement: string): ScorecardCriterion {
  if (/communicat|stakeholder|written|verbal|present|collaborat|mentor|customer|client|coach|negotiat|document/i.test(requirement)) {
    return "communication";
  }
  if (/problem|debug|troubleshoot|analy|optimi[sz]|diagnos|architect|design|root cause|trade-?off|scal/i.test(requirement)) {
    return "problem_solving";
  }
  return "technical";
}

const PROMPT_PRIORITY: Record<RequirementStatus, number> = { missing: 0, unverified: 1, partial: 2, matched: 3 };

const FOLLOW_UPS: Record<Exclude<RequirementStatus, "matched">, (requirement: string) => string> = {
  missing: (requirement) => `The application doesn't mention "${requirement}". Ask for a specific example.`,
  partial: (requirement) => `The application only partly covers "${requirement}". Ask what they personally did.`,
  unverified: (requirement) => `"${requirement}" can't be checked from the application text. Ask for a specific example.`,
};

// Picks questions from the shared interview set for the requirements the application doesn't evidence.
export function buildInterviewPrompts(alignment: RoleAlignment, limit = 4): InterviewPrompt[] {
  const gaps = alignment.items
    .filter((item) => item.status !== "matched")
    .sort((a, b) => PROMPT_PRIORITY[a.status] - PROMPT_PRIORITY[b.status]);

  const used: Record<ScorecardCriterion, number> = { technical: 0, communication: 0, problem_solving: 0 };
  const prompts: InterviewPrompt[] = [];
  for (const gap of gaps) {
    if (prompts.length >= limit) break;
    const criterion = criterionFor(gap.requirement);
    const questions = INTERVIEW_QUESTIONS[criterion];
    if (used[criterion] >= questions.length) continue;
    const status = gap.status as Exclude<RequirementStatus, "matched">;
    prompts.push({
      criterion,
      requirement: gap.requirement,
      question: questions[used[criterion]++],
      followUp: FOLLOW_UPS[status](gap.requirement),
    });
  }
  return prompts;
}

function stripTrailingPeriods(text: string): string {
  return text.replace(/\.+$/, "").trim();
}

function parseSkills(text: string | null | undefined): string[] {
  if (!text) return [];
  const items = text
    .split(/[,;\n•|]+/)
    .map(stripTrailingPeriods)
    .filter(Boolean);
  // A paragraph is not a skills list; it is quoted instead.
  return items.length > 0 && items.every((item) => item.length <= 40) ? [...new Set(items)] : [];
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function buildApplicationBrief(job: Pick<ScreeningJob, "title">, application: ScreeningApplication): ApplicationBrief {
  const skills = parseSkills(application.skills_summary);
  const location = stripTrailingPeriods(application.location ?? "");
  const availability = stripTrailingPeriods(application.availability ?? "");
  const cover = application.cover_letter?.trim();

  const links = [
    application.has_resume ? "a resume" : null,
    application.linkedin_url ? "a LinkedIn profile" : null,
    application.github_url ? "a GitHub or portfolio link" : null,
  ].filter((item): item is string => item !== null);

  const sentences = [`${application.full_name} applied for ${job.title}.`];
  if (location) sentences.push(`Location: ${location}.`);
  if (skills.length > 0) {
    const shown = skills.slice(0, 6).join(", ");
    sentences.push(`Lists ${skills.length} ${skills.length === 1 ? "skill" : "skills"}: ${shown}${skills.length > 6 ? ", and more" : ""}.`);
  }
  if (links.length > 0) sentences.push(`Provided ${joinList(links)}.`);
  if (availability) sentences.push(`Start date: ${availability}.`);

  const quotes: Excerpt[] = [];
  if (cover) {
    for (const sentence of segmentsOf(cover).slice(0, 2)) {
      quotes.push({ field: "Cover note", ...windowAround(sentence, new Set()) });
    }
  }

  const notProvided = [
    application.skills_summary?.trim() ? null : "Skills summary",
    cover ? null : "Cover note",
    links.length === 0 ? "Resume or profile links" : null,
  ].filter((item): item is string => item !== null);

  return { summary: sentences.join(" "), skills, quotes, notProvided };
}

export function buildScreeningInsights(job: ScreeningJob, application: ScreeningApplication): ScreeningInsights {
  const alignment = assessRoleAlignment(job, application);
  return {
    alignment,
    prompts: buildInterviewPrompts(alignment),
    brief: buildApplicationBrief(job, application),
    disclaimer: SCREENING_DISCLAIMER,
  };
}
