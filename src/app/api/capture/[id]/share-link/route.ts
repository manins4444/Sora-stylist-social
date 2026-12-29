import { actionFailed, authed, isSession } from "@/lib/api";
import { getCaptureView } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";
import { appUrl } from "@/lib/social/config";
import { signShareLink } from "@/lib/social/oauth-state";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const view = await getCaptureView(session, id);
    if (view.consent !== "granted") return jsonError("A signed client consent is required before a link can be made.", 403);
    const token = await signShareLink({ tenantId: session.tenantId, appointmentId: id });
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await withTenant(session.tenantId, (tx) =>
      tx.appointment.findFirst({ where: { id, tenantId: session.tenantId, stylistId: session.stylistId } }).then(async (appointment) => {
        if (!appointment) return;
        await tx.captureJob.updateMany({
          where: { appointmentId: id, tenantId: session.tenantId, stylistId: session.stylistId },
          data: { shareToken: token, shareExpiresAt: expires },
        });
      }),
    );
    return Response.json({ url: `${appUrl()}/compare/${token}`, expiresAt: expires.toISOString() });
  } catch (error) {
    return actionFailed(error);
  }
}
