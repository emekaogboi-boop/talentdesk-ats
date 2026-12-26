// Only the designated Vercel preview can use this isolated portfolio store.
export const portfolioPreview = process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "design/talentdesk-journal-289ca8";
