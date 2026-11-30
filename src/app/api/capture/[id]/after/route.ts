import { actionFailed, authed, isSession } from "@/lib/api";
import { ActionError } from "@/lib/capture/types";
import { saveAfter } from "@/lib/capture/actions";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "stylist");
    if (!isSession(session)) return session;
    const form = await request.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) throw new ActionError("Choose a photo first.", 400);
    const { id } = await context.params;
    const view = await saveAfter(session, id, Buffer.from(await file.arrayBuffer()));
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
