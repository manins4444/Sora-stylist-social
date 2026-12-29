import { actionFailed, authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const body = (await request.json()) as { token?: string };
    const token = body.token?.trim() ?? "";
    if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) return jsonError("That phone notification token is not valid.", 400);
    await withTenant(session.tenantId, (tx) =>
      tx.expoPushToken.upsert({
        where: { stylistId_token: { stylistId: session.stylistId, token } },
        create: { tenantId: session.tenantId, stylistId: session.stylistId, token },
        update: {},
      }),
    );
    return Response.json({ ok: true });
  } catch (error) {
    return actionFailed(error);
  }
}
