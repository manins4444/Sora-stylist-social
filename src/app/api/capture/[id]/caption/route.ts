import { actionFailed, authed, isSession } from "@/lib/api";
import { chooseCaption } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "stylist");
    if (!isSession(session)) return session;
    const body = (await request.json()) as { captionId?: string; text?: string };
    if (!body.captionId || typeof body.text !== "string" || !body.text.trim()) {
      return jsonError("Pick a caption first.", 400);
    }
    const { id } = await context.params;
    const view = await chooseCaption(session, id, body.captionId, body.text.trim());
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
