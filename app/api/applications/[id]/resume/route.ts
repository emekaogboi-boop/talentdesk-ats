import { NextResponse, type NextRequest } from "next/server";
import { HttpError, route } from "@/lib/api";
import { getStaff } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { RESUME_MIME_TYPES, resumeExtension } from "@/lib/types";
import { isUuid } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

// Staff only: stream the uploaded resume. Recruiters can open any resume; hiring managers only
// those of candidates on their own roles. Inline by default (preview), ?download=1 forces a download.
export const GET = route(async (request: NextRequest, { params }: Ctx) => {
  const staff = await getStaff(request);
  if (!staff) throw new HttpError(401, "Authentication required");
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Resume not found");

  const store = getStore();
  if (staff.role === "hiring_manager" && !(await store.canManagerAccess(id, staff.email))) {
    throw new HttpError(404, "Resume not found");
  }
  const resume = await store.getResume(id);
  if (!resume) throw new HttpError(404, "Resume not found");

  const extension = resumeExtension(resume.filename);
  // Only PDFs may render inline; anything else is always a download.
  const disposition =
    extension === "pdf" && request.nextUrl.searchParams.get("download") !== "1" ? "inline" : "attachment";
  const asciiName = resume.filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\;]/g, "_");

  return new NextResponse(resume.bytes as BodyInit, {
    headers: {
      "Content-Type": RESUME_MIME_TYPES[extension],
      "Content-Length": String(resume.bytes.byteLength),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(resume.filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
