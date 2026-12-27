import { actionFailed, authed, isSession } from "@/lib/api";
import { ActionError } from "@/lib/capture/types";
import { saveAfter } from "@/lib/capture/actions";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const form = await request.formData();
    const file = form.get("photo") ?? form.get("media");
    if (!(file instanceof File)) throw new ActionError("Choose a photo or video first.", 400);
    const { id } = await context.params;
    const view = await saveAfter(session, id, Buffer.from(await file.arrayBuffer()), file.type || null);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
