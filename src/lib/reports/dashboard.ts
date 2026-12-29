import { decryptString } from "@/lib/crypto";
import { averageMetrics, photoTips, type PhotoMetrics } from "@/lib/media/metrics";
import { readSocialAccount } from "@/lib/social/accounts";
import { fetchInstagramEngagement, fetchTikTokEngagement } from "@/lib/social/publish";
import { ensureFreshAccount } from "@/lib/social/tokens";
import { withTenant } from "@/lib/with-tenant";
import type { SessionPayload } from "@/lib/session-token";

function asMetrics(value: unknown): { before: PhotoMetrics; after: PhotoMetrics } | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { before?: PhotoMetrics; after?: PhotoMetrics };
  if (!record.before || !record.after) return null;
  return { before: record.before, after: record.after };
}

export function weekBounds(now = new Date()): { start: Date; end: Date; previousStart: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = start.getUTCDay() || 7;
  start.setUTCDate(start.getUTCDate() - day + 1);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  const previousStart = new Date(start);
  previousStart.setUTCDate(previousStart.getUTCDate() - 7);
  return { start, end, previousStart };
}

function engagementScore(post: { likes: number | null; comments: number | null; views: number | null; shares: number | null }): number {
  return (post.likes ?? 0) + (post.comments ?? 0) * 2 + (post.shares ?? 0) * 2 + (post.views ?? 0) / 20;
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
    const stored = await readSocialAccount(session, platform);
    if (!stored) continue;
    const account = await ensureFreshAccount(session, stored);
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

function sumPosts(posts: Array<{ likes: number | null; comments: number | null; views: number | null; shares: number | null; engagementAt: Date | null }>) {
  const hasEngagement = posts.some((post) => post.engagementAt);
  return {
    posts: posts.length,
    likes: hasEngagement ? posts.reduce((sum, post) => sum + (post.likes ?? 0), 0) : null,
    comments: hasEngagement ? posts.reduce((sum, post) => sum + (post.comments ?? 0), 0) : null,
    views: hasEngagement ? posts.reduce((sum, post) => sum + (post.views ?? 0), 0) : null,
    shares: hasEngagement ? posts.reduce((sum, post) => sum + (post.shares ?? 0), 0) : null,
    engagementReady: hasEngagement,
  };
}

export async function stylistDashboard(session: SessionPayload, now = new Date()) {
  await refreshEngagement(session).catch(() => undefined);
  const bounds = weekBounds(now);
  return withTenant(session.tenantId, async (tx) => {
    const posts = await tx.post.findMany({
      where: {
        tenantId: session.tenantId,
        stylistId: session.stylistId,
        status: { in: ["handed_off", "downloaded"] },
        createdAt: { gte: bounds.start, lt: bounds.end },
      },
      orderBy: { createdAt: "desc" },
    });
    const previous = await tx.post.findMany({
      where: {
        tenantId: session.tenantId,
        stylistId: session.stylistId,
        status: { in: ["handed_off", "downloaded"] },
        createdAt: { gte: bounds.previousStart, lt: bounds.start },
      },
    });
    const latestJob = await tx.captureJob.findFirst({
      where: { tenantId: session.tenantId, stylistId: session.stylistId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: { photoMetricsJson: true },
    });
    const salonJobs = await tx.captureJob.findMany({
      where: { tenantId: session.tenantId, posts: { some: { status: { in: ["handed_off", "downloaded"] } } } },
      select: {
        photoMetricsJson: true,
        posts: { select: { likes: true, comments: true, views: true, shares: true, engagementAt: true } },
      },
    });
    const ranked = salonJobs
      .map((job) => ({
        metrics: asMetrics(job.photoMetricsJson)?.after ?? null,
        score: Math.max(0, ...job.posts.filter((post) => post.engagementAt).map((post) => engagementScore(post))),
        engaged: job.posts.some((post) => post.engagementAt),
      }))
      .filter((job) => job.metrics);
    const engaged = ranked.filter((job) => job.engaged).sort((a, b) => b.score - a.score);
    const top = engaged.slice(0, Math.max(1, Math.ceil(engaged.length / 3)));
    const salon = averageMetrics((top.length > 0 ? top : ranked).map((job) => job.metrics!).filter(Boolean));
    const latest = asMetrics(latestJob?.photoMetricsJson);
    const current = sumPosts(posts);
    const last = sumPosts(previous);
    const notices = await tx.appNotice.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    const stylist = await tx.stylist.findFirst({ where: { id: session.stylistId, tenantId: session.tenantId } });
    return {
      ...current,
      lastWeekPosts: last.posts,
      lastWeekLikes: last.likes,
      comparedWithTopPosts: top.length > 0,
      tips: latest ? photoTips({ before: latest.before, after: latest.after, salon }) : ["Take a before and after, then come back for tips."],
      comparedWithSalon: Boolean(salon),
      notices: notices.map((notice) => ({
        id: notice.id,
        title: notice.title,
        body: notice.body,
        href: notice.href,
        createdAt: notice.createdAt.toISOString(),
      })),
      notifyChannel: stylist?.notifyChannel ?? "none",
      weeklyOptOut: stylist?.weeklyOptOut ?? false,
      hasEmail: Boolean(stylist?.notifyEmailEnc && decryptString(stylist.notifyEmailEnc)),
      hasPhone: Boolean(stylist?.notifyPhoneEnc && decryptString(stylist.notifyPhoneEnc)),
    };
  });
}
