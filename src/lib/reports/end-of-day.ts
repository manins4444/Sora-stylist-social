import { decryptString } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { salonNow, todayRange } from "@/lib/dates";
import { resolveConsent } from "@/lib/consent/policy";
import type { PhotoMetrics } from "@/lib/media/metrics";
import { isNotifyChannel, sendNotice } from "@/lib/notify/send";
import { sendExpoPush } from "@/lib/push/expo";
import { sendPush } from "@/lib/push/send";
import { estimatedTicketCents, recommendCapture, type RecommendCandidate } from "@/lib/reports/recommend";
import { appUrl } from "@/lib/social/config";
import { withTenant } from "@/lib/with-tenant";

function asMetrics(value: unknown): PhotoMetrics | null {
  if (!value || typeof value !== "object") return null;
  const after = (value as { after?: PhotoMetrics }).after;
  if (!after || typeof after.brightness !== "number") return null;
  return after;
}

export function endOfDayWindow(now = new Date()): boolean {
  const hour = salonNow(now).hour;
  return hour >= 17 && hour < 21;
}

export async function runEndOfDay(now = new Date(), force = false) {
  if (!force && !endOfDayWindow(now)) return { skipped: true, notices: 0, dryRuns: 0 };
  const dayKey = salonNow(now).toISODate() ?? now.toISOString().slice(0, 10);
  const range = todayRange(now);
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
  let notices = 0;
  let dryRuns = 0;
  let skipped = 0;
  for (const tenant of tenants) {
    const stylists = await withTenant(tenant.id, (tx) =>
      tx.stylist.findMany({ where: { tenantId: tenant.id, active: true, role: "stylist" } }),
    );
    for (const stylist of stylists) {
      const existing = await withTenant(tenant.id, (tx) =>
        tx.dayNudge.findUnique({ where: { stylistId_dayKey: { stylistId: stylist.id, dayKey } } }),
      );
      if (existing?.noticeSentAt && existing.messageSentAt && existing.pushSentAt) {
        skipped += 1;
        continue;
      }
      const snapshot = await withTenant(tenant.id, async (tx) => {
        const posts = await tx.post.count({
          where: {
            tenantId: tenant.id,
            stylistId: stylist.id,
            createdAt: { gte: range.start, lt: range.end },
            status: { in: ["handed_off", "downloaded"] },
          },
        });
        const jobs = await tx.captureJob.findMany({
          where: { tenantId: tenant.id, stylistId: stylist.id, appointment: { startAt: { gte: range.start, lt: range.end } } },
          include: {
            appointment: { include: { service: true } },
            consents: { select: { event: true, signedAt: true } },
            posts: { select: { status: true, likes: true, comments: true, views: true, engagementAt: true } },
            media: { select: { kind: true, deletedAt: true, byteSize: true } },
          },
        });
        const history = await tx.captureJob.findMany({
          where: { tenantId: tenant.id, stylistId: stylist.id },
          include: {
            appointment: { include: { service: true } },
            posts: { select: { likes: true, comments: true, views: true, engagementAt: true } },
          },
          take: 80,
          orderBy: { updatedAt: "desc" },
        });
        return { posts, jobs, history };
      });
      if (snapshot.posts >= stylist.dailyPostGoal) {
        skipped += 1;
        continue;
      }
      const serviceScores = new Map<string, number>();
      for (const job of snapshot.history) {
        const engaged = job.posts.filter((post) => post.engagementAt);
        if (engaged.length === 0) continue;
        const score = engaged.reduce((sum, post) => sum + (post.likes ?? 0) + (post.comments ?? 0) * 2 + (post.views ?? 0) / 50, 0) / engaged.length;
        const key = job.appointment.service.name;
        serviceScores.set(key, Math.max(serviceScores.get(key) ?? 0, score));
      }
      const candidates: RecommendCandidate[] = snapshot.jobs.flatMap((job) => {
        const consent = resolveConsent(job.consents.map((item) => ({ event: item.event, at: item.signedAt })));
        const hasAfter = job.media.some((item) => item.kind === "after" && !item.deletedAt && item.byteSize > 0);
        const shared = job.posts.some((post) => post.status === "handed_off" || post.status === "downloaded");
        if (!hasAfter) return [];
        return [
          {
            appointmentId: job.appointmentId,
            consentGranted: consent === "granted",
            shared,
            serviceName: job.appointment.service.name,
            ticketCents: estimatedTicketCents(job.appointment.service.name, job.appointment.service.ticketCents),
            metrics: asMetrics(job.photoMetricsJson),
            serviceScore: serviceScores.get(job.appointment.service.name) ?? 0,
          },
        ];
      });
      const pick = recommendCapture(candidates);
      const link = pick ? `${appUrl()}/login?next=/capture/${pick.appointmentId}` : `${appUrl()}/login?next=/today`;
      const body = pick
        ? `${stylist.displayName}, you have not reached today's posting goal. The best consented before-and-after to post is ${pick.serviceName}. Open it here: ${link}`
        : `${stylist.displayName}, you have not reached today's posting goal, and there is no consented before-and-after ready to post yet.`;
      const payload = { posts: snapshot.posts, goal: stylist.dailyPostGoal, recommendedAppointmentId: pick?.appointmentId ?? "", body };

      if (!existing?.noticeSentAt) {
        await withTenant(tenant.id, async (tx) => {
          await tx.dayNudge.upsert({
            where: { stylistId_dayKey: { stylistId: stylist.id, dayKey } },
            create: {
              tenantId: tenant.id,
              stylistId: stylist.id,
              dayKey,
              recommendedAppointmentId: pick?.appointmentId ?? "",
              payloadJson: payload,
              noticeSentAt: new Date(),
            },
            update: { recommendedAppointmentId: pick?.appointmentId ?? "", payloadJson: payload, noticeSentAt: new Date() },
          });
          await tx.appNotice.create({
            data: {
              tenantId: tenant.id,
              stylistId: stylist.id,
              title: "Post one before and after",
              body,
              href: pick ? `/capture/${pick.appointmentId}` : "/today",
            },
          });
        });
        notices += 1;
      }

      if (!existing?.pushSentAt) {
        const subscriptions = await withTenant(tenant.id, (tx) =>
          tx.pushSubscription.findMany({ where: { tenantId: tenant.id, stylistId: stylist.id } }),
        );
        for (const subscription of subscriptions) {
          await sendPush(subscription, {
            title: "Post one before and after",
            body: pick ? `Open the ${pick.serviceName} set and share it.` : "Today's posting goal is still open.",
            url: pick ? `/capture/${pick.appointmentId}` : "/today",
          });
        }
        const devices = await withTenant(tenant.id, (tx) =>
          tx.expoPushToken.findMany({ where: { tenantId: tenant.id, stylistId: stylist.id } }),
        );
        for (const device of devices) {
          await sendExpoPush(
            device.token,
            "Post one before and after",
            pick ? `Open the ${pick.serviceName} set and share it.` : "Today's posting goal is still open.",
            pick ? `/capture/${pick.appointmentId}` : "/today",
          );
        }
        await withTenant(tenant.id, (tx) =>
          tx.dayNudge.update({ where: { stylistId_dayKey: { stylistId: stylist.id, dayKey } }, data: { pushSentAt: new Date() } }),
        );
      }

      if (!existing?.messageSentAt) {
        const channel = isNotifyChannel(stylist.notifyChannel) ? stylist.notifyChannel : "none";
        const sent = await sendNotice({
          channel,
          email: stylist.notifyEmailEnc ? decryptString(stylist.notifyEmailEnc) : null,
          phone: stylist.notifyPhoneEnc ? decryptString(stylist.notifyPhoneEnc) : null,
          subject: "Today's before and after",
          body,
        });
        if (sent.dryRun) dryRuns += 1;
        await withTenant(tenant.id, (tx) =>
          tx.dayNudge.update({ where: { stylistId_dayKey: { stylistId: stylist.id, dayKey } }, data: { messageSentAt: new Date() } }),
        );
      }
    }
  }
  return { skipped: false, notices, dryRuns, alreadyDone: skipped, dayKey };
}
