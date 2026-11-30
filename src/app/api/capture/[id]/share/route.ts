import { actionFailed, authed, isSession } from "@/lib/api";
import { recordShare } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";

const OUTCOMES = ["handed_off", "downloaded", "cancelled"] as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "stylist");
    if (!isSession(session)) return session;
    const body = (await request.json()) as { outcome?: string };
    const outcome = OUTCOMES.find((item) => item === body.outcome);
    if (!outcome) return jsonError("That share result is not valid.", 400);
    const { id } = await context.params;
    const view = await recordShare(session, id, outcome);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
