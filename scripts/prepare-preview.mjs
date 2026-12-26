import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

// Generate independent deployment-local session keys so separate serverless
// instances can verify the demo cookies. This file belongs to the build only.
if (process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "design/talentdesk-journal-289ca8") {
  const keys = {
    AUTH_SECRET: randomBytes(32).toString("hex"),
    CANDIDATE_SESSION_SECRET: randomBytes(32).toString("hex"),
  };
  writeFileSync("lib/preview-keys.ts",
    'import "server-only";\nexport const previewKeys: Record<string, string> = ' + JSON.stringify(keys) + ';\n');
}
