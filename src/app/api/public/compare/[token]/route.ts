import { readShareLink } from "@/lib/social/oauth-state";
import { publicMediaAllowed } from "@/lib/privacy/public-media";
import { jsonError } from "@/lib/http";
import { withTenant } from "@/lib/with-tenant";
import { publicMediaUrl } from "@/lib/social/publish";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const parsed = await readShareLink(token);
  if (!parsed) return jsonError("That link is not available.", 404);
  if (!(await publicMediaAllowed(parsed.tenantId, parsed.appointmentId))) return jsonError("That link is not available.", 404);
  const job = await withTenant(parsed.tenantId, (tx) =>
    tx.captureJob.findFirst({
      where: { appointmentId: parsed.appointmentId, tenantId: parsed.tenantId, shareToken: token },
      select: { shareExpiresAt: true },
    }),
  );
  if (!job?.shareExpiresAt || job.shareExpiresAt.getTime() < Date.now()) return jsonError("That link has expired.", 404);
  return Response.json({
    beforeUrl: await publicMediaUrl(parsed.tenantId, parsed.appointmentId, "before"),
    afterUrl: await publicMediaUrl(parsed.tenantId, parsed.appointmentId, "after"),
  });
}
