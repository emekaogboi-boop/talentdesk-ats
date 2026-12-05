import { describe, expect, it } from "vitest";
import { INTERVIEW_QUESTIONS } from "@/lib/interview-questions";
import {
  assessRoleAlignment,
  buildApplicationBrief,
  buildInterviewPrompts,
  buildScreeningInsights,
  SCREENING_DISCLAIMER,
  type ScreeningApplication,
  type ScreeningJob,
} from "@/lib/screening-insights";

const job: ScreeningJob = {
  title: "Senior Frontend Engineer",
  requirements: [
    "5+ years of experience building React applications",
    "Strong written and verbal communication",
    "Experience with TypeScript",
    "Kubernetes deployment experience",
  ],
};

const application: ScreeningApplication = {
  full_name: "Tomas Rivera",
  location: "Lisbon, Portugal",
  skills_summary: "React, TypeScript, Node.js, GraphQL",
  cover_letter:
    "I have built React dashboards for six years. My written design documents are short and clear.\nI mentor junior engineers.",
  availability: "Two weeks",
  has_resume: true,
  linkedin_url: "https://www.linkedin.com/in/tomas",
};

function statusOf(requirement: string, app: ScreeningApplication = application) {
  const item = assessRoleAlignment(job, app).items.find((i) => i.requirement === requirement);
  if (!item) throw new Error(`missing ${requirement}`);
  return item;
}

describe("assessRoleAlignment", () => {
  it("marks requirements the application evidences as matched with verbatim excerpts", () => {
    const item = statusOf("Experience with TypeScript");
    expect(item.status).toBe("matched");
    expect(item.matchedTerms).toEqual(["typescript"]);
    expect(item.excerpts[0]).toEqual({ field: "Skills", text: "React, TypeScript, Node.js, GraphQL", truncated: false });
  });

  it("flags requirements with no supporting wording as missing", () => {
    const item = statusOf("Kubernetes deployment experience");
    expect(item.status).toBe("missing");
    expect(item.excerpts).toEqual([]);
  });

  it("treats a partly covered requirement as partial", () => {
    const item = statusOf("Strong written and verbal communication");
    expect(item.status).toBe("partial");
    expect(item.matchedTerms).toEqual(["written"]);
    expect(item.missingTerms).toEqual(["verbal", "communication"]);
  });

  it("only quotes text that exists in the application", () => {
    const haystack = `${application.skills_summary}\n${application.cover_letter}`;
    for (const item of assessRoleAlignment(job, application).items) {
      for (const excerpt of item.excerpts) expect(haystack).toContain(excerpt.text);
    }
  });

  it("adds a note when a requirement states years that the application does not", () => {
    const item = statusOf("5+ years of experience building React applications");
    expect(item.status).toBe("matched");
    expect(item.note).toMatch(/years of experience/i);
  });

  it("recognises aliases and ignores case and punctuation", () => {
    const result = assessRoleAlignment(
      { title: "Engineer", requirements: ["Node.js services", "Strong JavaScript fundamentals"] },
      { full_name: "A", skills_summary: "NODEJS; js" },
    );
    expect(result.items.map((i) => i.status)).toEqual(["matched", "matched"]);
  });

  it("windows long sentences without altering the wording", () => {
    const long = `${"Filler words keep this sentence long. ".repeat(1)}${"word ".repeat(80)}Kubernetes is something I run daily ${"more ".repeat(60)}end.`;
    const item = assessRoleAlignment(
      { title: "SRE", requirements: ["Kubernetes"] },
      { full_name: "A", cover_letter: long },
    ).items[0];
    expect(item.excerpts[0].truncated).toBe(true);
    expect(item.excerpts[0].text).toContain("Kubernetes");
    expect(long).toContain(item.excerpts[0].text);
  });

  it("reports no application text and marks every requirement missing", () => {
    const result = assessRoleAlignment(job, { full_name: "A" });
    expect(result.hasApplicationText).toBe(false);
    expect(result.matched).toBe(0);
    expect(result.items.every((i) => i.status === "missing")).toBe(true);
  });

  it("handles a role with no requirements", () => {
    const result = assessRoleAlignment({ title: "Engineer", requirements: ["  "] }, application);
    expect(result).toMatchObject({ items: [], matched: 0, total: 0 });
  });

  it("leaves requirements with no comparable keywords unverified", () => {
    const result = assessRoleAlignment({ title: "Engineer", requirements: ["Strong experience"] }, application);
    expect(result.items[0].status).toBe("unverified");
  });
});

describe("buildInterviewPrompts", () => {
  it("targets missing requirements first and draws on the shared question set", () => {
    const prompts = buildInterviewPrompts(assessRoleAlignment(job, application));
    expect(prompts[0].requirement).toBe("Kubernetes deployment experience");
    expect(prompts[0].criterion).toBe("technical");
    expect(prompts[0].followUp).toContain("doesn't mention");
    for (const prompt of prompts) {
      expect(INTERVIEW_QUESTIONS[prompt.criterion]).toContain(prompt.question);
    }
    expect(prompts.map((p) => p.requirement)).not.toContain("Experience with TypeScript");
  });

  it("routes communication gaps to communication questions without repeating a question", () => {
    const alignment = assessRoleAlignment(
      { title: "Lead", requirements: ["Stakeholder communication", "Customer presentations", "Mentoring peers", "Negotiation skills"] },
      { full_name: "A", skills_summary: "Rust" },
    );
    const prompts = buildInterviewPrompts(alignment, 10);
    expect(prompts.every((p) => p.criterion === "communication")).toBe(true);
    expect(new Set(prompts.map((p) => p.question)).size).toBe(prompts.length);
    expect(prompts.length).toBeLessThanOrEqual(INTERVIEW_QUESTIONS.communication.length);
  });

  it("returns nothing when every requirement is evidenced and respects the limit", () => {
    const covered = assessRoleAlignment({ title: "Engineer", requirements: ["TypeScript"] }, application);
    expect(buildInterviewPrompts(covered)).toEqual([]);
    expect(buildInterviewPrompts(assessRoleAlignment(job, { full_name: "A" }), 2)).toHaveLength(2);
  });
});

describe("buildApplicationBrief", () => {
  it("summarises only what was submitted", () => {
    const brief = buildApplicationBrief(job, application);
    expect(brief.summary).toBe(
      "Tomas Rivera applied for Senior Frontend Engineer. Location: Lisbon, Portugal. Lists 4 skills: React, TypeScript, Node.js, GraphQL. Provided a resume and a LinkedIn profile. Start date: Two weeks.",
    );
    expect(brief.skills).toEqual(["React", "TypeScript", "Node.js", "GraphQL"]);
    expect(brief.quotes.map((q) => q.text)).toEqual([
      "I have built React dashboards for six years.",
      "My written design documents are short and clear.",
    ]);
    expect(brief.notProvided).toEqual([]);
  });

  it("lists what the candidate left out instead of guessing", () => {
    const brief = buildApplicationBrief(job, { full_name: "Sam Lee" });
    expect(brief.summary).toBe("Sam Lee applied for Senior Frontend Engineer.");
    expect(brief.notProvided).toEqual(["Skills summary", "Cover note", "Resume or profile links"]);
    expect(brief.skills).toEqual([]);
  });

  it("drops the trailing full stop from the last skill", () => {
    const brief = buildApplicationBrief(job, { full_name: "A", skills_summary: "React, testing strategy." });
    expect(brief.skills).toEqual(["React", "testing strategy"]);
    expect(brief.summary).toContain("React, testing strategy.");
    expect(brief.summary).not.toContain("..");
  });

  it("does not split a free-text paragraph into skills", () => {
    const brief = buildApplicationBrief(job, {
      full_name: "A",
      skills_summary: "I mostly work on large-scale data platforms and have led two migrations to the cloud.",
    });
    expect(brief.skills).toEqual([]);
    expect(brief.notProvided).not.toContain("Skills summary");
  });
});

describe("buildScreeningInsights", () => {
  it("bundles the three views with the human-review disclaimer", () => {
    const insights = buildScreeningInsights(job, application);
    expect(insights.alignment.total).toBe(4);
    expect(insights.prompts.length).toBeGreaterThan(0);
    expect(insights.brief.summary).toContain("Tomas Rivera");
    expect(insights.disclaimer).toBe(SCREENING_DISCLAIMER);
  });
});
