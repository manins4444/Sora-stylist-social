import { actionFailed, authed, isSession } from "@/lib/api";
import { recordShare } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";

const OUTCOMES = ["handed_off", "downloaded", "cancelled"] as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const body = (await request.json()) as { outcome?: string; channel?: string };
    const outcome = OUTCOMES.find((item) => item === body.outcome);
    if (!outcome) return jsonError("That share result is not valid.", 400);
    const channel =
      body.channel === "tiktok_share_sheet"
        ? "tiktok_share_sheet"
        : body.channel === "facebook_share_sheet"
          ? "facebook_share_sheet"
          : "instagram_share_sheet";
    const { id } = await context.params;
    const view = await recordShare(session, id, outcome, channel);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
