import { actionFailed, authed, isSession } from "@/lib/api";
import { startWalkInCapture } from "@/lib/capture/actions";

export async function POST(request: Request) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    let body: { clientFirstName?: string; serviceName?: string } = {};
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      body = (await request.json()) as { clientFirstName?: string; serviceName?: string };
    }
    const view = await startWalkInCapture(session, {
      clientFirstName: typeof body.clientFirstName === "string" ? body.clientFirstName : "",
      serviceName: typeof body.serviceName === "string" ? body.serviceName : "",
    });
    return Response.json({ appointmentId: view.appointmentId, view });
  } catch (error) {
    return actionFailed(error);
  }
}
