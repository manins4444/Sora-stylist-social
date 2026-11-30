import type { AppointmentStatus } from "@/lib/scheduling/t15";
import { nextDispatch } from "@/lib/scheduling/t15";
import { clientRefHmac, encryptString, tenantHmacSecret } from "@/lib/crypto";
import { firstNameExpiry } from "@/lib/privacy";
import type { Tx } from "@/lib/with-tenant";
import { withTenant, writeAudit } from "@/lib/with-tenant";
import type { ImportPlanItem } from "@/lib/booking/csv-import";

export async function saveAppointment(
  tx: Tx,
  input: {
    tenantId: string;
    locationId: string;
    stylistId: string;
    serviceId: string;
    externalId: string;
    provider: string;
    startAt: Date;
    status: AppointmentStatus;
    clientFirstName: string;
    clientExternalId: string | null;
    resetPrompt?: boolean;
  },
): Promise<string> {
  const now = new Date();
  const data = {
    locationId: input.locationId,
    stylistId: input.stylistId,
    serviceId: input.serviceId,
    provider: input.provider,
    startAt: input.startAt,
    status: input.status,
    clientFirstNameEnc: encryptString(input.clientFirstName),
    clientRefHmac: clientRefHmac(tenantHmacSecret(), input.provider, input.clientExternalId || input.externalId),
    piiExpiresAt: firstNameExpiry(input.startAt),
    piiRedacted: false,
  };
  const existing = await tx.appointment.findUnique({
    where: { tenantId_externalId: { tenantId: input.tenantId, externalId: input.externalId } },
    include: { promptDispatch: true },
  });
  const saved = existing
    ? await tx.appointment.update({ where: { id: existing.id }, data })
    : await tx.appointment.create({ data: { ...data, tenantId: input.tenantId, externalId: input.externalId } });
  const dispatch = nextDispatch({
    startAt: saved.startAt,
    status: saved.status,
    existing: existing?.promptDispatch ?? null,
    now,
  });
  const sentAt = input.resetPrompt ? null : dispatch.sentAt;
  await tx.promptDispatch.upsert({
    where: { appointmentId: saved.id },
    create: { tenantId: input.tenantId, appointmentId: saved.id, dueAt: dispatch.dueAt, sentAt },
    update: { dueAt: dispatch.dueAt, sentAt },
  });
  return saved.id;
}

export async function persistPlans(
  tenantId: string,
  locationId: string,
  plans: ImportPlanItem[],
  provider: string,
  actorId: string | null,
): Promise<number> {
  return withTenant(tenantId, async (tx) => {
    for (const plan of plans) {
      const service = await tx.service.upsert({
        where: { tenantId_name: { tenantId, name: plan.serviceName } },
        create: { tenantId, name: plan.serviceName, isVisual: true, leadMinutes: 15 },
        update: {},
      });
      await saveAppointment(tx, {
        tenantId,
        locationId,
        stylistId: plan.stylistId,
        serviceId: service.id,
        externalId: plan.externalId,
        provider,
        startAt: plan.startAt,
        status: plan.status,
        clientFirstName: plan.clientFirstName,
        clientExternalId: plan.clientExternalId,
      });
    }
    await writeAudit(tx, {
      tenantId,
      actorId,
      action: "appointments.import",
      entity: "appointment",
      entityId: tenantId,
      diff: { count: plans.length, provider },
    });
    return plans.length;
  });
}
