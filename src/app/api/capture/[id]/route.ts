import { actionFailed, authed, isSession } from "@/lib/api";
import { getCaptureView } from "@/lib/capture/actions";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(_request);
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const view = await getCaptureView(session, id);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
