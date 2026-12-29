import { actionFailed, authed, isSession } from "@/lib/api";
import { autoEnhanceLook, resetLook, saveLook, undoLook } from "@/lib/capture/actions";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const body = (await request.json()) as { action?: string };
    const view =
      body.action === "undo"
        ? await undoLook(session, id)
        : body.action === "reset"
          ? await resetLook(session, id)
          : body.action === "enhance"
            ? await autoEnhanceLook(session, id)
            : await saveLook(session, id, body);
    return Response.json({ view });
  } catch (error) {
    return actionFailed(error);
  }
}
