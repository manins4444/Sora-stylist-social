import { actionFailed, authed, isSession } from "@/lib/api";
import { readPhoto } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";

export async function GET(request: Request, context: { params: Promise<{ id: string; kind: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id, kind } = await context.params;
    if (kind !== "before" && kind !== "after" && kind !== "composite" && kind !== "signature") {
      return jsonError("That photo is not available.", 404);
    }
    const photo = await readPhoto(session, id, kind);
    if (!photo) return jsonError("That photo is not available.", 404);
    return new Response(new Uint8Array(photo.bytes), {
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return actionFailed(error);
  }
}
