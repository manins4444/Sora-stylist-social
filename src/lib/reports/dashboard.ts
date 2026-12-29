import { decryptString } from "@/lib/crypto";
import { averageMetrics, photoTips, type PhotoMetrics } from "@/lib/media/metrics";
import { readSocialAccount } from "@/lib/social/accounts";
import { fetchInstagramEngagement, fetchTikTokEngagement } from "@/lib/social/publish";
import { withTenant } from "@/lib/with-tenant";
import type { SessionPayload } from "@/lib/session-token";

function asMetrics(value: unknown): { before: PhotoMetrics; after: PhotoMetrics } | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { before?: PhotoMetrics; after?: PhotoMetrics };
  if (!record.before || !record.after) return null;
  return { before: record.before, after: record.after };
}

export async function refreshEngagement(session: SessionPayload): Promise<void> {
  const posts = await withTenant(session.tenantId, (tx) =>
    tx.post.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId, platformPostId: { not: "" } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  );
  for (const post of posts) {
    const platform = post.channel.startsWith("tiktok") ? "tiktok" : "instagram";
    const account = await readSocialAccount(session, platform);
    if (!account) continue;
    const stats =
      platform === "instagram"
        ? await fetchInstagramEngagement(account.accessToken, post.platformPostId)
        : await fetchTikTokEngagement(account.accessToken, post.platformPostId);
    if (!stats) continue;
    await withTenant(session.tenantId, (tx) =>
      tx.post.update({
        where: { id: post.id },
        data: { ...stats, engagementAt: new Date() },
      }),
    );
  }
}

export async function stylistDashboard(session: SessionPayload) {
  await refreshEngagement(session).catch(() => undefined);
  return withTenant(session.tenantId, async (tx) => {
    const posts = await tx.post.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId, status: { in: ["handed_off", "downloaded"] } },
      orderBy: { createdAt: "desc" },
    });
    const jobs = await tx.captureJob.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId },
      select: { photoMetricsJson: true, posts: { select: { status: true } } },
    });
    const salonJobs = await tx.captureJob.findMany({
      where: { tenantId: session.tenantId, posts: { some: { status: { in: ["handed_off", "downloaded"] } } } },
      select: { photoMetricsJson: true },
    });
    const mine = jobs.map((job) => asMetrics(job.photoMetricsJson)?.after).filter((item): item is PhotoMetrics => Boolean(item));
    const salon = averageMetrics(
      salonJobs.map((job) => asMetrics(job.photoMetricsJson)?.after).filter((item): item is PhotoMetrics => Boolean(item)),
    );
    const latest = jobs.map((job) => asMetrics(job.photoMetricsJson)).find((item) => item) ?? null;
    const likes = posts.reduce((sum, post) => sum + (post.likes ?? 0), 0);
    const comments = posts.reduce((sum, post) => sum + (post.comments ?? 0), 0);
    const views = posts.reduce((sum, post) => sum + (post.views ?? 0), 0);
    const shares = posts.reduce((sum, post) => sum + (post.shares ?? 0), 0);
    const hasEngagement = posts.some((post) => post.engagementAt);
    const notices = await tx.appNotice.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    const stylist = await tx.stylist.findFirst({ where: { id: session.stylistId, tenantId: session.tenantId } });
    return {
      posts: posts.length,
      likes: hasEngagement ? likes : null,
      comments: hasEngagement ? comments : null,
      views: hasEngagement ? views : null,
      shares: hasEngagement ? shares : null,
      engagementReady: hasEngagement,
      tips: latest ? photoTips({ before: latest.before, after: latest.after, salon }) : ["Take a before and after, then come back for tips."],
      comparedWithSalon: Boolean(salon && mine.length > 0),
      notices: notices.map((notice) => ({ id: notice.id, title: notice.title, body: notice.body, createdAt: notice.createdAt.toISOString() })),
      notifyChannel: stylist?.notifyChannel ?? "none",
      weeklyOptOut: stylist?.weeklyOptOut ?? false,
      hasEmail: Boolean(stylist?.notifyEmailEnc && decryptString(stylist.notifyEmailEnc)),
      hasPhone: Boolean(stylist?.notifyPhoneEnc && decryptString(stylist.notifyPhoneEnc)),
    };
  });
}
