import { actionFailed, authed, isSession } from "@/lib/api";
import { ensureDemoData } from "@/lib/demo/ensure";
import { jsonError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    if (process.env.DEMO_TOOLS !== "true") return jsonError("Demo tools are off.", 403);
    await ensureDemoData();
    return Response.json({ ok: true });
  } catch (error) {
    return actionFailed(error);
  }
}
