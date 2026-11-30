import { actionFailed, authed, isSession } from "@/lib/api";
import { withdrawConsent } from "@/lib/capture/actions";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const view = await withdrawConsent(session, id);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
