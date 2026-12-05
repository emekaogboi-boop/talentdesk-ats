export const REVIEWER_RECRUITER_EMAIL = "recruiter.review@talentdesk.demo";
export const REVIEWER_MANAGER_EMAIL = "manager.review@talentdesk.demo";
export const DEFAULT_REVIEWER_PASSWORD = "ReviewTalentDesk2026!";

export interface ReviewerAccess {
  recruiterEmail: string;
  managerEmail: string;
  password: string;
}

/** Sandbox credentials for evaluators. Returns null unless NEXT_PUBLIC_SHOW_REVIEWER_ACCESS is "true". */
export function getReviewerAccess(): ReviewerAccess | null {
  if (process.env.NEXT_PUBLIC_SHOW_REVIEWER_ACCESS?.trim().toLowerCase() !== "true") return null;
  return {
    recruiterEmail: REVIEWER_RECRUITER_EMAIL,
    managerEmail: REVIEWER_MANAGER_EMAIL,
    password: process.env.NEXT_PUBLIC_REVIEWER_PASSWORD?.trim() || DEFAULT_REVIEWER_PASSWORD,
  };
}
