const UNSAFE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export const isStateChanging = (method: string) => UNSAFE_METHODS.has(method.toUpperCase());

function hostOf(value: string): string | null {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

// Hosts the browser may legitimately send requests from: the one it reached us on, plus any
// extra origins listed in TALENTDESK_ALLOWED_ORIGINS (comma separated, e.g. a www alias).
function allowedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const own = forwarded || request.headers.get("host") || new URL(request.url).host;
  hosts.add(own.toLowerCase());
  for (const origin of (process.env.TALENTDESK_ALLOWED_ORIGINS ?? "").split(",")) {
    const host = hostOf(origin.trim());
    if (host) hosts.add(host);
  }
  return hosts;
}

// Strict: a state-changing request must carry an Origin (or, failing that, a Referer) that
// matches this site. A request with neither header is rejected, not waved through.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const source = origin ?? request.headers.get("referer");
  if (!source || source === "null") return false;
  const host = hostOf(source);
  return host !== null && allowedHosts(request).has(host);
}
