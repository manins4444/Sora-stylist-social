import { decryptString } from "@/lib/crypto";
import { beforePhotoPrompt, shouldSendPrompt } from "@/lib/scheduling/t15";
import { withTenant } from "@/lib/with-tenant";
import { sendPush } from "@/lib/push/send";
import { prisma } from "@/lib/db";
import { toDbBytes } from "@/lib/media/storage";

const SUCCESS_SHARE = ["handed_off", "downloaded"];

export async function redactExpiredNames(tenantId: string, now = new Date()): Promise<void> {
  await withTenant(tenantId, (tx) =>
    tx.appointment.updateMany({
      where: { tenantId, piiRedacted: false, piiExpiresAt: { lte: now } },
      data: { clientFirstNameEnc: "", piiRedacted: true },
    }),
  );
}

export async function deleteExpiredUnsharedPhotos(tenantId: string, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  await withTenant(tenantId, async (tx) => {
    const jobs = await tx.captureJob.findMany({
      where: {
        tenantId,
        createdAt: { lt: cutoff },
        posts: { none: { status: { in: SUCCESS_SHARE } } },
        media: { some: { deletedAt: null } },
      },
      select: { id: true },
    });
    if (jobs.length === 0) return;
    await tx.mediaAsset.updateMany({
      where: { tenantId, captureJobId: { in: jobs.map((job) => job.id) }, deletedAt: null },
      data: { bytes: toDbBytes(Buffer.alloc(0)), byteSize: 0, deletedAt: now, sha256: "deleted" },
    });
  });
}

export async function dispatchDuePrompts(tenantId: string, now = new Date()): Promise<{ sent: number }> {
  const due = await withTenant(tenantId, (tx) =>
    tx.promptDispatch.findMany({
      where: { tenantId, sentAt: null, dueAt: { lte: now } },
      include: { appointment: { include: { stylist: { include: { pushSubscriptions: true } } } } },
    }),
  );
  let sent = 0;
  for (const row of due) {
    const appointment = row.appointment;
    const promptable = shouldSendPrompt({
      startAt: appointment.startAt,
      status: appointment.status,
      sentAt: null,
      now,
    });
    const channel = promptable ? (appointment.stylist.pushSubscriptions.length > 0 ? "push" : "inapp") : "skipped";
    const claimed = await withTenant(tenantId, (tx) =>
      tx.promptDispatch.updateMany({
        where: { id: row.id, sentAt: null },
        data: { sentAt: now, channel },
      }),
    );
    if (claimed.count === 0 || !promptable) continue;
    const firstName = appointment.piiRedacted ? null : decryptString(appointment.clientFirstNameEnc);
    const body = beforePhotoPrompt(firstName);
    for (const subscription of appointment.stylist.pushSubscriptions) {
      const result = await sendPush(subscription, {
        title: "Salon Sora",
        body,
        url: `/capture/${appointment.id}`,
      });
      if (result.gone) {
        await withTenant(tenantId, (tx) => tx.pushSubscription.deleteMany({ where: { id: subscription.id, tenantId } }));
      }
    }
    sent += 1;
  }
  return { sent };
}

export async function runMaintenance(now = new Date()): Promise<{ tenants: number; sent: number }> {
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  let sent = 0;
  for (const tenant of tenants) {
    await redactExpiredNames(tenant.id, now);
    await deleteExpiredUnsharedPhotos(tenant.id, now);
    const result = await dispatchDuePrompts(tenant.id, now);
    sent += result.sent;
  }
  return { tenants: tenants.length, sent };
}
