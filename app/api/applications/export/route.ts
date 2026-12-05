import { NextResponse, type NextRequest } from "next/server";
import { route, validationError } from "@/lib/api";
import { requireRecruiter } from "@/lib/auth";
import { applicantsToCsv } from "@/lib/csv";
import { getStore } from "@/lib/store";
import type { ApplicationWithJob } from "@/lib/types";
import { validateApplicationListQuery } from "@/lib/validation";

const EXPORT_PAGE_SIZE = 100;
const EXPORT_MAX_ROWS = 5000;

// Recruiters only: every applicant matching the same filters and sort as the list endpoint (page
// parameters are ignored), as a CSV download. Capped at EXPORT_MAX_ROWS rows.
export const GET = route(async (request: NextRequest) => {
  await requireRecruiter(request);
  const parsed = validateApplicationListQuery(request.nextUrl.searchParams);
  if (!parsed.ok) throw validationError(parsed.fields);

  const store = getStore();
  const rows: ApplicationWithJob[] = [];
  for (let page = 1; rows.length < EXPORT_MAX_ROWS; page++) {
    const { data, total } = await store.listApplications({ ...parsed.value, page, page_size: EXPORT_PAGE_SIZE });
    rows.push(...data);
    if (data.length < EXPORT_PAGE_SIZE || rows.length >= total) break;
  }

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(applicantsToCsv(rows.slice(0, EXPORT_MAX_ROWS)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="talentdesk-applicants-${day}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
