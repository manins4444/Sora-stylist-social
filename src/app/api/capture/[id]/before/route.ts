import { actionFailed, authed, isSession } from "@/lib/api";
import { ActionError } from "@/lib/capture/types";
import { saveBefore } from "@/lib/capture/actions";

async function photoBytes(request: Request): Promise<Buffer> {
  const form = await request.formData();
  const file = form.get("photo");
  if (!(file instanceof File)) throw new ActionError("Choose a photo first.", 400);
  return Buffer.from(await file.arrayBuffer());
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "stylist");
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const view = await saveBefore(session, id, await photoBytes(request));
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
