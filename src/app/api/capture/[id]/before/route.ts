import { actionFailed, authed, isSession } from "@/lib/api";
import { ActionError } from "@/lib/capture/types";
import { saveBefore } from "@/lib/capture/actions";

export const runtime = "nodejs";
export const maxDuration = 60;

async function mediaBytes(request: Request): Promise<{ bytes: Buffer; mimeType: string | null }> {
  const form = await request.formData();
  const file = form.get("photo") ?? form.get("media");
  if (!(file instanceof File)) throw new ActionError("Choose a photo or video first.", 400);
  return { bytes: Buffer.from(await file.arrayBuffer()), mimeType: file.type || null };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const media = await mediaBytes(request);
    const view = await saveBefore(session, id, media.bytes, media.mimeType);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
