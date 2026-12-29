import { actionFailed, authed, isSession } from "@/lib/api";
import { captionWithContact } from "@/lib/captions/cta";
import { getCaptureView, recordShare } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";
import { readSocialAccount, isSocialPlatform, type SocialPlatform } from "@/lib/social/accounts";
import { publicMediaUrl, publishFacebook, publishInstagram, publishTikTok } from "@/lib/social/publish";
import { ensureFreshAccount } from "@/lib/social/tokens";
import { withTenant } from "@/lib/with-tenant";

function channelFor(platform: SocialPlatform): string {
  switch (platform) {
    case "instagram":
      return "instagram_api";
    case "tiktok":
      return "tiktok_api";
    case "facebook":
      return "facebook_api";
    default: {
      const neverPlatform: never = platform;
      return neverPlatform;
    }
  }
}

function labelFor(platform: SocialPlatform): string {
  switch (platform) {
    case "instagram":
      return "Instagram";
    case "tiktok":
      return "TikTok";
    case "facebook":
      return "Facebook";
    default: {
      const neverPlatform: never = platform;
      return neverPlatform;
    }
  }
}

async function publishOne(
  session: Parameters<typeof readSocialAccount>[0],
  appointmentId: string,
  platform: SocialPlatform,
  caption: string,
  video: boolean,
) {
  const stored = await readSocialAccount(session, platform);
  if (!stored) {
    return { mode: "handoff" as const, platform, reason: `Connect ${labelFor(platform)} first, or share from this phone.` };
  }
  const account = await ensureFreshAccount(session, stored);
  const mediaUrl = await publicMediaUrl(session.tenantId, appointmentId, video ? "reel" : "composite");
  switch (platform) {
    case "instagram":
      return publishInstagram({
        accessToken: account.accessToken,
        igUserId: account.platformUserId,
        caption,
        mediaUrl,
        video,
      });
    case "tiktok":
      return publishTikTok({
        accessToken: account.accessToken,
        caption,
        mediaUrl,
        video,
      });
    case "facebook":
      return publishFacebook({
        accessToken: account.accessToken,
        pageId: account.platformUserId,
        caption,
        mediaUrl,
        video,
      });
    default: {
      const neverPlatform: never = platform;
      return neverPlatform;
    }
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const body = (await request.json()) as { platform?: string };
    const platforms: SocialPlatform[] =
      body.platform === "both" || body.platform === "connected"
        ? (["instagram", "tiktok", "facebook"] as SocialPlatform[])
        : body.platform && isSocialPlatform(body.platform)
          ? [body.platform]
          : [];
    if (platforms.length === 0) return jsonError("Choose Instagram, TikTok, Facebook, or the connected accounts.", 400);
    const { id } = await context.params;
    const view = await getCaptureView(session, id);
    if (view.consent !== "granted") return jsonError("A signed client consent is required before anything can be shared.", 403);
    if (!view.chosenText) return jsonError("Pick a caption first.", 409);
    const caption = captionWithContact(view.chosenText, { ...view.contact, cta: view.look.cta });
    const video = view.output === "video" && Boolean(view.reelVersion);
    const results = [];
    let latest = view;
    const connectedOnly = body.platform === "both" || body.platform === "connected";
    for (const platform of platforms) {
      if (connectedOnly && !(await readSocialAccount(session, platform))) continue;
      const result = await publishOne(session, id, platform, caption, video);
      results.push(result);
      if (result.mode === "posted") {
        latest = await recordShare(session, id, "handed_off", channelFor(platform));
        const job = await withTenant(session.tenantId, (tx) =>
          tx.appointment.findFirst({
            where: { id, tenantId: session.tenantId, stylistId: session.stylistId },
            select: { captureJob: { select: { id: true } } },
          }),
        );
        if (job?.captureJob) {
          await withTenant(session.tenantId, (tx) =>
            tx.post.updateMany({
              where: { captureJobId: job.captureJob!.id, channel: channelFor(platform) },
              data: { platformPostId: result.platformPostId },
            }),
          );
        }
      }
    }
    if (results.length === 0) return Response.json({ mode: "handoff", reason: "Connect an account first, or share from this phone.", results });
    if (results.every((item) => item.mode === "posted")) {
      return Response.json({ mode: "posted", view: latest, results });
    }
    if (results.some((item) => item.mode === "posted")) {
      return Response.json({ mode: "partial", view: latest, results });
    }
    const first = results[0];
    return Response.json({ mode: "handoff", reason: first && first.mode === "handoff" ? first.reason : "Share from this phone.", results });
  } catch (error) {
    return actionFailed(error);
  }
}
