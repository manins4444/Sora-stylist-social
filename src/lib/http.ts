import { readBearerToken } from "@/lib/auth/request-session";
import { readSessionToken } from "@/lib/session-token";

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export async function assertSameOrigin(req: Request): Promise<void> {
  const bearer = readBearerToken(req.headers.get("authorization"));
  if (bearer && (await readSessionToken(bearer))) return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const hostHeader = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!hostHeader) return;
  const host = hostHeader.split(",")[0]?.trim();
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new Error("bad origin");
  }
  if (!host || originHost !== host) throw new Error("bad origin");
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

export function loginIssuesToken(body: { issueToken?: unknown }): boolean {
  return body.issueToken === true;
}
