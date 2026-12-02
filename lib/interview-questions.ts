import type { ScorecardCriterion } from "./types";

// The same questions for every interview, grouped by the scorecard criterion they inform,
// so ratings stay comparable across candidates and interviewers.
export const INTERVIEW_QUESTIONS: Record<ScorecardCriterion, readonly string[]> = {
  technical: [
    "Walk me through a project you owned end to end. What was your part, and what would you change now?",
    "Tell me about the hardest technical or craft decision you made recently. What trade-offs did you weigh?",
    "How do you check the quality of your own work before you hand it over?",
  ],
  communication: [
    "Describe a time you had to explain something complex to someone without your background.",
    "Tell me about a disagreement with a teammate. How did you handle it and what happened?",
    "How do you keep stakeholders informed when a plan changes?",
  ],
  problem_solving: [
    "Describe a problem with no clear answer. How did you break it down?",
    "Tell me about a time something you shipped failed. How did you find the cause and what changed afterwards?",
    "You have two urgent tasks and time for one. How do you choose?",
  ],
};
