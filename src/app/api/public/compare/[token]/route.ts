import { stylistBookingUrl } from "@/lib/booking/stylist-link";
import { readShareLink } from "@/lib/social/oauth-state";
import { publicMediaAllowed } from "@/lib/privacy/public-media";
import { jsonError } from "@/lib/http";
import { SALON } from "@/lib/salon";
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
      select: {
        shareExpiresAt: true,
        stylist: { select: { displayName: true, bookingUrl: true } },
        tenant: { select: { name: true, bookingUrl: true } },
        media: { where: { deletedAt: null }, select: { kind: true, byteSize: true } },
      },
    }),
  );
  if (!job?.shareExpiresAt || job.shareExpiresAt.getTime() < Date.now()) return jsonError("That link has expired.", 404);
  return Response.json({
    beforeUrl: await publicMediaUrl(
      parsed.tenantId,
      parsed.appointmentId,
      job.media.some((item) => item.kind === "before_poster" && item.byteSize > 0) ? "before_poster" : "before",
    ),
    afterUrl: await publicMediaUrl(
      parsed.tenantId,
      parsed.appointmentId,
      job.media.some((item) => item.kind === "after_poster" && item.byteSize > 0) ? "after_poster" : "after",
    ),
    salonName: job.tenant.name || SALON.name,
    stylistName: job.stylist.displayName,
    phone: SALON.phone,
    phoneTel: SALON.phoneTel,
    bookingUrl: stylistBookingUrl(job.stylist.bookingUrl, job.tenant.bookingUrl),
  });
}
