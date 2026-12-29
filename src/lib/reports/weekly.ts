import { decryptString } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { isNotifyChannel, sendNotice } from "@/lib/notify/send";
import { sendPush } from "@/lib/push/send";
import { sendExpoPush } from "@/lib/push/expo";
import { appUrl } from "@/lib/social/config";
import { stylistDashboard, weekBounds } from "@/lib/reports/dashboard";
import { withTenant } from "@/lib/with-tenant";

export async function runWeeklyReports(now = new Date()) {
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
  const start = weekBounds(now).start;
  let notices = 0;
  let dryRuns = 0;
  let skipped = 0;
  for (const tenant of tenants) {
    const stylists = await withTenant(tenant.id, (tx) =>
      tx.stylist.findMany({ where: { tenantId: tenant.id, active: true, role: "stylist" } }),
    );
    for (const stylist of stylists) {
      if (stylist.weeklyOptOut) continue;
      const existing = await withTenant(tenant.id, (tx) =>
        tx.weeklyReport.findUnique({ where: { stylistId_weekStart: { stylistId: stylist.id, weekStart: start } } }),
      );
      if (existing?.noticeSentAt && existing.messageSentAt && existing.pushSentAt) {
        skipped += 1;
        continue;
      }
      const session = {
        stylistId: stylist.id,
        tenantId: tenant.id,
        role: "stylist" as const,
        name: stylist.displayName,
        staffCode: stylist.staffCode,
      };
      const report = existing?.payloadJson && typeof existing.payloadJson === "object" ? (existing.payloadJson as Awaited<ReturnType<typeof stylistDashboard>>) : await stylistDashboard(session, now);
      const link = `${appUrl()}/login?next=/dashboard`;
      const body = [
        `${stylist.displayName}, here is your week at ${tenant.name}.`,
        `You made ${report.posts} post${report.posts === 1 ? "" : "s"} this week, and ${report.lastWeekPosts} last week.`,
        report.engagementReady
          ? `Likes ${report.likes ?? 0}. Comments ${report.comments ?? 0}. Views ${report.views ?? 0}.`
          : "Engagement numbers are not in yet.",
        report.tips[0] ?? "",
        `Open your report: ${link}`,
      ]
        .filter(Boolean)
        .join(" ");

      if (!existing?.noticeSentAt) {
        await withTenant(tenant.id, async (tx) => {
          await tx.weeklyReport.upsert({
            where: { stylistId_weekStart: { stylistId: stylist.id, weekStart: start } },
            create: { tenantId: tenant.id, stylistId: stylist.id, weekStart: start, payloadJson: report, noticeSentAt: new Date() },
            update: { payloadJson: report, noticeSentAt: new Date() },
          });
          await tx.appNotice.create({
            data: {
              tenantId: tenant.id,
              stylistId: stylist.id,
              title: "Your weekly report",
              body,
              href: "/dashboard",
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
          await sendPush(subscription, { title: "Your weekly report", body: "Open your report to see this week's posts.", url: "/dashboard" });
        }
        const devices = await withTenant(tenant.id, (tx) =>
          tx.expoPushToken.findMany({ where: { tenantId: tenant.id, stylistId: stylist.id } }),
        );
        for (const device of devices) {
          await sendExpoPush(device.token, "Your weekly report", "Open your report to see this week's posts.");
        }
        await withTenant(tenant.id, (tx) =>
          tx.weeklyReport.update({
            where: { stylistId_weekStart: { stylistId: stylist.id, weekStart: start } },
            data: { pushSentAt: new Date() },
          }),
        );
      }

      if (!existing?.messageSentAt) {
        const channel = isNotifyChannel(stylist.notifyChannel) ? stylist.notifyChannel : "none";
        const sent = await sendNotice({
          channel,
          email: stylist.notifyEmailEnc ? decryptString(stylist.notifyEmailEnc) : null,
          phone: stylist.notifyPhoneEnc ? decryptString(stylist.notifyPhoneEnc) : null,
          subject: "Your Salon Sora weekly report",
          body,
        });
        if (sent.dryRun) dryRuns += 1;
        await withTenant(tenant.id, (tx) =>
          tx.weeklyReport.update({
            where: { stylistId_weekStart: { stylistId: stylist.id, weekStart: start } },
            data: { messageSentAt: new Date() },
          }),
        );
      }
    }
  }
  return { notices, dryRuns, skipped, weekStart: start.toISOString() };
}
