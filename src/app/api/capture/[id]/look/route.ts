import { actionFailed, authed, isSession } from "@/lib/api";
import { saveLook } from "@/lib/capture/actions";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const body = await request.json();
    const view = await saveLook(session, id, body);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
