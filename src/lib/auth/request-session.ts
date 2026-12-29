import { readSessionToken, SESSION_COOKIE, type SessionPayload } from "@/lib/session-token";

export const MOBILE_CLIENT_HEADER = "x-sora-client";
export const MOBILE_CLIENT_VALUE = "ios";

export function readBearerToken(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)/i.exec(header.trim());
  return match?.[1] ?? null;
}

export function readCookieValue(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    if (key !== name) continue;
    const value = trimmed.slice(index + 1).trim();
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function isMobileClient(request: Request): boolean {
  return request.headers.get(MOBILE_CLIENT_HEADER)?.trim().toLowerCase() === MOBILE_CLIENT_VALUE;
}

export function requestSessionToken(request: Request): string | null {
  return readBearerToken(request.headers.get("authorization")) ?? readCookieValue(request.headers.get("cookie"), SESSION_COOKIE);
}

export async function readSessionFromRequest(request: Request): Promise<SessionPayload | null> {
  const token = requestSessionToken(request);
  if (!token) return null;
  return readSessionToken(token);
}
