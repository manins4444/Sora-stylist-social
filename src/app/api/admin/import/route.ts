import { readFile } from "fs/promises";
import path from "path";
import { actionFailed, authed, isSession } from "@/lib/api";
import { parseAppointmentFile, planImport } from "@/lib/booking/csv-import";
import { persistPlans } from "@/lib/booking/persist";
import { SALON_TZ } from "@/lib/salon";
import { jsonError } from "@/lib/http";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Choose a CSV or Excel file.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const report = parseAppointmentFile(bytes, file.name || "upload.csv", SALON_TZ);
    const directory = await withTenant(session.tenantId, async (tx) => {
      const stylists = await tx.stylist.findMany({
        where: { tenantId: session.tenantId, role: "stylist", active: true },
        select: { id: true, displayName: true },
      });
      const services = await tx.service.findMany({
        where: { tenantId: session.tenantId },
        select: { id: true, name: true },
      });
      const location = await tx.location.findFirst({ where: { tenantId: session.tenantId }, select: { id: true } });
      return { stylists, services, locationId: location?.id ?? null };
    });
    if (!directory.locationId) return jsonError("Add a location before importing.", 500);
    const planned = planImport(report, directory.stylists, directory.services);
    const written = planned.plans.length
      ? await persistPlans(session.tenantId, directory.locationId, planned.plans, "csv", session.stylistId)
      : 0;
    return Response.json({
      imported: written,
      errors: planned.errors.map((error) => ({ row: error.row, message: error.message })),
    });
  } catch (error) {
    return actionFailed(error);
  }
}

export async function GET(request: Request) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const file = await readFile(path.join(process.cwd(), "samples", "meevo-appointments.sample.csv"));
    return new Response(file, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=meevo-appointments.sample.csv",
      },
    });
  } catch (error) {
    return actionFailed(error);
  }
}
