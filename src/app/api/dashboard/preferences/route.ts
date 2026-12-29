import { authed, isSession } from "@/lib/api";
import { encryptString } from "@/lib/crypto";
import { jsonError } from "@/lib/http";
import { isNotifyChannel } from "@/lib/notify/send";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const body = (await request.json()) as { channel?: string; email?: string; phone?: string; weeklyOptOut?: boolean };
  if (body.channel && !isNotifyChannel(body.channel)) return jsonError("Choose email, text, or no message.", 400);
  await withTenant(session.tenantId, (tx) =>
    tx.stylist.update({
      where: { id: session.stylistId },
      data: {
        ...(body.channel ? { notifyChannel: body.channel } : {}),
        ...(typeof body.weeklyOptOut === "boolean" ? { weeklyOptOut: body.weeklyOptOut } : {}),
        ...(body.email !== undefined ? { notifyEmailEnc: body.email.trim() ? encryptString(body.email.trim()) : "" } : {}),
        ...(body.phone !== undefined ? { notifyPhoneEnc: body.phone.trim() ? encryptString(body.phone.trim()) : "" } : {}),
      },
    }),
  );
  return Response.json({ ok: true });
}
