import { actionFailed, authed, isSession } from "@/lib/api";
import { declineConsent, decodeSignature, saveConsent } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";
import type { Likeness } from "@/lib/consent/policy";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "stylist");
    if (!isSession(session)) return session;
    const body = (await request.json()) as { accepted?: boolean; likeness?: string; signature?: string };
    const { id } = await context.params;
    if (body.accepted === false) {
      const view = await declineConsent(session, id);
      return Response.json({ view });
    }
    if (body.accepted !== true) return jsonError("Ask the client to agree or decline.", 400);
    const likeness: Likeness = body.likeness === "back_of_head" ? "back_of_head" : body.likeness === "face" ? "face" : "face";
    if (body.likeness !== "face" && body.likeness !== "back_of_head") {
      return jsonError("Choose face or back of the head.", 400);
    }
    const view = await saveConsent(session, id, { likeness, signaturePng: decodeSignature(body.signature ?? "") });
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
