import { ActionError } from "@/lib/capture/types";
import { readSessionFromRequest } from "@/lib/auth/request-session";
import { assertSameOrigin, jsonError } from "@/lib/http";
import { getSession } from "@/lib/session";
import type { SessionPayload, SessionRole } from "@/lib/session-token";
import { withTenant } from "@/lib/with-tenant";

export async function authed(request: Request, role?: SessionRole): Promise<SessionPayload | Response> {
  try {
    await assertSameOrigin(request);
  } catch {
    return jsonError("That request was blocked.", 403);
  }
  const session = (await readSessionFromRequest(request)) ?? (await getSession());
  if (!session) return jsonError("Sign in required.", 401);
  if (role && session.role !== role) {
    return jsonError(role === "manager" ? "Managers only." : "Only a stylist can do that.", 403);
  }
  const active = await withTenant(session.tenantId, (tx) =>
    tx.stylist.findFirst({
      where: { id: session.stylistId, tenantId: session.tenantId, active: true },
      select: { id: true },
    }),
  );
  if (!active) return jsonError("This sign-in is no longer active.", 401);
  return session;
}

export function isSession(value: SessionPayload | Response): value is SessionPayload {
  return !(value instanceof Response);
}

export function actionFailed(error: unknown): Response {
  if (error instanceof ActionError) return jsonError(error.message, error.status);
  console.error(error instanceof Error ? error.message : "request failed");
  return jsonError("Something went wrong. Try again.", 500);
}
