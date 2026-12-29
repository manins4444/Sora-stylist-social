import { isMobileClient, readBearerToken } from "@/lib/auth/request-session";

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Sora-Client",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}

export function withCors(request: Request, response: Response): Response {
  const headers = corsHeaders(request);
  if (Object.keys(headers).length === 0) return response;
  const next = new Response(response.body, response);
  for (const [key, value] of Object.entries(headers)) next.headers.set(key, value);
  return next;
}

export function assertSameOrigin(req: Request): void {
  if (isMobileClient(req)) return;
  if (readBearerToken(req.headers.get("authorization"))) return;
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
