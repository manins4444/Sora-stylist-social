import { decryptString } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { isNotifyChannel, sendNotice } from "@/lib/notify/send";
import { appUrl } from "@/lib/social/config";
import { stylistDashboard } from "@/lib/reports/dashboard";
import { withTenant } from "@/lib/with-tenant";

function weekStart(now = new Date()): Date {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  return date;
}

export async function runWeeklyReports(now = new Date()) {
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
  const start = weekStart(now);
  let notices = 0;
  let dryRuns = 0;
  for (const tenant of tenants) {
    const stylists = await withTenant(tenant.id, (tx) =>
      tx.stylist.findMany({ where: { tenantId: tenant.id, active: true, role: "stylist" } }),
    );
    for (const stylist of stylists) {
      if (stylist.weeklyOptOut) continue;
      const session = {
        stylistId: stylist.id,
        tenantId: tenant.id,
        role: "stylist" as const,
        name: stylist.displayName,
        staffCode: stylist.staffCode,
      };
      const report = await stylistDashboard(session);
      const body = [
        `${stylist.displayName}, here is your week at ${tenant.name}.`,
        `You made ${report.posts} post${report.posts === 1 ? "" : "s"}.`,
        report.engagementReady
          ? `Likes ${report.likes ?? 0}. Comments ${report.comments ?? 0}. Views ${report.views ?? 0}.`
          : "Engagement numbers are not in yet.",
        report.tips[0] ?? "",
        `Open your report: ${appUrl()}/dashboard`,
      ]
        .filter(Boolean)
        .join(" ");
      await withTenant(tenant.id, async (tx) => {
        await tx.weeklyReport.upsert({
          where: { stylistId_weekStart: { stylistId: stylist.id, weekStart: start } },
          create: { tenantId: tenant.id, stylistId: stylist.id, weekStart: start, payloadJson: report },
          update: { payloadJson: report },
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
      const channel = isNotifyChannel(stylist.notifyChannel) ? stylist.notifyChannel : "none";
      const sent = await sendNotice({
        channel,
        email: stylist.notifyEmailEnc ? decryptString(stylist.notifyEmailEnc) : null,
        phone: stylist.notifyPhoneEnc ? decryptString(stylist.notifyPhoneEnc) : null,
        subject: "Your Salon Sora weekly report",
        body,
      });
      if (sent.dryRun) dryRuns += 1;
    }
  }
  return { notices, dryRuns, weekStart: start.toISOString() };
}
