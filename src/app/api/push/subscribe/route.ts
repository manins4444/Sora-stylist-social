import { actionFailed, authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { withTenant, writeAudit } from "@/lib/with-tenant";

export async function POST(request: Request) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const body = (await request.json()) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    const endpoint = body.endpoint?.trim() ?? "";
    const p256dh = body.keys?.p256dh?.trim() ?? "";
    const authKey = body.keys?.auth?.trim() ?? "";
    if (!endpoint.startsWith("https://") || !p256dh || !authKey) {
      return jsonError("That push subscription is incomplete.", 400);
    }
    await withTenant(session.tenantId, async (tx) => {
      await tx.pushSubscription.upsert({
        where: { stylistId_endpoint: { stylistId: session.stylistId, endpoint } },
        create: { tenantId: session.tenantId, stylistId: session.stylistId, endpoint, p256dh, auth: authKey },
        update: { p256dh, auth: authKey },
      });
      await writeAudit(tx, {
        tenantId: session.tenantId,
        actorId: session.stylistId,
        action: "push.subscribe",
        entity: "stylist",
        entityId: session.stylistId,
        diff: { endpointHost: new URL(endpoint).host },
      });
    });
    return Response.json({ ok: true });
  } catch (error) {
    return actionFailed(error);
  }
}
