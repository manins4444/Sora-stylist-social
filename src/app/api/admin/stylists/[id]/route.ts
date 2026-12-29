import bcrypt from "bcryptjs";
import { actionFailed, authed, isSession } from "@/lib/api";
import { isValidPin } from "@/lib/auth/pin";
import { jsonError } from "@/lib/http";
import { withTenant, writeAudit } from "@/lib/with-tenant";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const { id } = await context.params;
    const body = (await request.json()) as { pin?: string; active?: boolean; bookingUrl?: string };
    if (body.bookingUrl !== undefined && body.bookingUrl.trim() && !/^https?:\/\//.test(body.bookingUrl.trim())) {
      return jsonError("Enter a booking link that starts with https.", 400);
    }
    if (body.pin !== undefined && !isValidPin(body.pin)) return jsonError("Use a 4 to 6 digit PIN.", 400);
    if (id === session.stylistId && body.active === false) return jsonError("You can't turn off your own sign-in.", 400);
    const updated = await withTenant(session.tenantId, async (tx) => {
      const existing = await tx.stylist.findFirst({ where: { id, tenantId: session.tenantId } });
      if (!existing) return null;
      await tx.stylist.update({
        where: { id },
        data: {
          ...(body.pin ? { pinHash: await bcrypt.hash(body.pin, 10) } : {}),
          ...(typeof body.active === "boolean" ? { active: body.active } : {}),
          ...(body.bookingUrl !== undefined ? { bookingUrl: body.bookingUrl.trim() } : {}),
        },
      });
      await writeAudit(tx, {
        tenantId: session.tenantId,
        actorId: session.stylistId,
        action: body.pin ? "stylist.pin" : "stylist.active",
        entity: "stylist",
        entityId: id,
        diff: { active: body.active, pinChanged: Boolean(body.pin) },
      });
      return true;
    });
    if (!updated) return jsonError("That stylist was not found.", 404);
    return Response.json({ ok: true });
  } catch (error) {
    return actionFailed(error);
  }
}
