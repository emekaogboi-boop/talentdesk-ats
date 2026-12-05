import { describe, expect, it, vi } from "vitest";
import { DEFAULT_REVIEWER_PASSWORD, getReviewerAccess } from "@/lib/reviewer-access";

describe("reviewer sandbox access", () => {
  it("is hidden unless explicitly enabled", () => {
    expect(getReviewerAccess()).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_SHOW_REVIEWER_ACCESS", "false");
    expect(getReviewerAccess()).toBeNull();
  });

  it("lists both sandbox accounts with the default password", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_REVIEWER_ACCESS", "true");
    expect(getReviewerAccess()).toEqual({
      recruiterEmail: "recruiter.review@talentdesk.demo",
      managerEmail: "manager.review@talentdesk.demo",
      password: DEFAULT_REVIEWER_PASSWORD,
    });
  });

  it("uses NEXT_PUBLIC_REVIEWER_PASSWORD when it is set", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_REVIEWER_ACCESS", "true");
    vi.stubEnv("NEXT_PUBLIC_REVIEWER_PASSWORD", "AnotherSandboxPass1!");
    expect(getReviewerAccess()?.password).toBe("AnotherSandboxPass1!");
  });
});
