import { readPublicMedia } from "@/lib/social/oauth-state";
import { readPhoto, type ReadableMediaKind } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";
import { publicMediaAllowed } from "@/lib/privacy/public-media";
import type { SessionPayload } from "@/lib/session-token";

export const runtime = "nodejs";

const KINDS: ReadableMediaKind[] = ["before", "after", "composite", "reel", "before_poster", "after_poster"];

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const parsed = await readPublicMedia(token);
  if (!parsed || !KINDS.includes(parsed.kind as ReadableMediaKind)) return jsonError("That file is not available.", 404);
  if (!(await publicMediaAllowed(parsed.tenantId, parsed.appointmentId))) return jsonError("That file is not available.", 404);
  const session: SessionPayload = {
    stylistId: "public",
    tenantId: parsed.tenantId,
    role: "manager",
    name: "public",
    staffCode: "public",
  };
  const photo = await readPhoto(session, parsed.appointmentId, parsed.kind as ReadableMediaKind);
  if (!photo) return jsonError("That file is not available.", 404);
  return new Response(new Uint8Array(photo.bytes), {
    headers: { "Content-Type": photo.mimeType, "Cache-Control": "private, max-age=30" },
  });
}
