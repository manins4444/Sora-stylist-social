import { actionFailed, authed, isSession } from "@/lib/api";
import { getCaptureView, recordShare } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";
import { readSocialAccount, isSocialPlatform } from "@/lib/social/accounts";
import { publicMediaUrl, publishInstagram, publishTikTok } from "@/lib/social/publish";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const body = (await request.json()) as { platform?: string };
    if (!body.platform || !isSocialPlatform(body.platform)) return jsonError("Choose Instagram or TikTok.", 400);
    const { id } = await context.params;
    const view = await getCaptureView(session, id);
    if (!view.chosenText) return jsonError("Pick a caption first.", 409);
    const account = await readSocialAccount(session, body.platform);
    if (!account) {
      return Response.json({
        mode: "handoff",
        reason: `Connect ${body.platform === "tiktok" ? "TikTok" : "Instagram"} first, or share from this phone.`,
      });
    }
    const video = view.output === "video" && Boolean(view.reelVersion);
    const kind = video ? "reel" : "composite";
    const mediaUrl = await publicMediaUrl(session.tenantId, id, kind);
    const result =
      body.platform === "instagram"
        ? await publishInstagram({
            accessToken: account.accessToken,
            igUserId: account.platformUserId,
            caption: view.chosenText,
            mediaUrl,
            video,
          })
        : await publishTikTok({
            accessToken: account.accessToken,
            caption: view.chosenText,
            mediaUrl,
            video,
          });
    if (result.mode === "posted") {
      const next = await recordShare(session, id, "handed_off", body.platform === "tiktok" ? "tiktok_api" : "instagram_api");
      const job = await withTenant(session.tenantId, (tx) =>
        tx.appointment.findFirst({ where: { id, tenantId: session.tenantId }, select: { captureJob: { select: { id: true } } } }),
      );
      if (job?.captureJob) {
        await withTenant(session.tenantId, (tx) =>
          tx.post.updateMany({
            where: { captureJobId: job.captureJob!.id, channel: body.platform === "tiktok" ? "tiktok_api" : "instagram_api" },
            data: { platformPostId: result.platformPostId },
          }),
        );
      }
      return Response.json({ mode: "posted", view: next, platformPostId: result.platformPostId });
    }
    return Response.json(result);
  } catch (error) {
    return actionFailed(error);
  }
}
