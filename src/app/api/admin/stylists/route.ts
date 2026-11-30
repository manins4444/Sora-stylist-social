import bcrypt from "bcryptjs";
import { actionFailed, authed, isSession } from "@/lib/api";
import { isValidPin, normalizeStaffCode } from "@/lib/auth/pin";
import { jsonError } from "@/lib/http";
import { withTenant, writeAudit } from "@/lib/with-tenant";

export async function POST(request: Request) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const body = (await request.json()) as {
      displayName?: string;
      staffCode?: string;
      pin?: string;
      igHandle?: string;
      role?: string;
    };
    const displayName = body.displayName?.trim() ?? "";
    const staffCode = normalizeStaffCode(body.staffCode ?? "");
    const pin = body.pin?.trim() ?? "";
    const role = body.role === "manager" ? "manager" : "stylist";
    if (displayName.length < 2 || !staffCode || !isValidPin(pin)) {
      return jsonError("Name, staff code, and a 4 to 6 digit PIN are required.", 400);
    }
    const igHandle = (body.igHandle ?? "").trim().replace(/^@+/, "");
    const created = await withTenant(session.tenantId, async (tx) => {
      const location = await tx.location.findFirst({ where: { tenantId: session.tenantId } });
      if (!location) throw new Error("missing location");
      const row = await tx.stylist.create({
        data: {
          tenantId: session.tenantId,
          locationId: location.id,
          displayName,
          staffCode,
          igHandle,
          pinHash: await bcrypt.hash(pin, 10),
          role,
          active: true,
        },
      });
      await writeAudit(tx, {
        tenantId: session.tenantId,
        actorId: session.stylistId,
        action: "stylist.create",
        entity: "stylist",
        entityId: row.id,
        diff: { staffCode, role },
      });
      return row.id;
    });
    return Response.json({ id: created });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return jsonError("That staff code is already in use.", 409);
    }
    return actionFailed(error);
  }
}
