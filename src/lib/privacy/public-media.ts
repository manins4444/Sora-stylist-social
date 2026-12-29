import { resolveConsent } from "@/lib/consent/policy";
import { withTenant } from "@/lib/with-tenant";

export async function publicMediaAllowed(tenantId: string, appointmentId: string): Promise<boolean> {
  return withTenant(tenantId, async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      select: { captureJob: { select: { consents: { select: { event: true, signedAt: true } } } } },
    });
    const consent = resolveConsent((appointment?.captureJob?.consents ?? []).map((item) => ({ event: item.event, at: item.signedAt })));
    return consent === "granted";
  });
}
