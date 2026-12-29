import { MeevoApiConnector } from "@/lib/booking/connector";
import { meevoConfig } from "@/lib/booking/meevo";
import { planImport } from "@/lib/booking/csv-import";
import { persistPlans } from "@/lib/booking/persist";
import { todayRange } from "@/lib/dates";
import { withTenant } from "@/lib/with-tenant";

let lastSync = 0;

export async function syncMeevoToday(tenantId: string, now = new Date()): Promise<number> {
  if (!meevoConfig()) return 0;
  if (Date.now() - lastSync < 10 * 60 * 1000) return 0;
  lastSync = Date.now();
  const range = todayRange(now);
  const connector = new MeevoApiConnector();
  const rows = await connector.listAppointments({ from: range.start, to: range.end });
  const directory = await withTenant(tenantId, async (tx) => {
    const stylists = await tx.stylist.findMany({
      where: { tenantId, role: "stylist", active: true },
      select: { id: true, displayName: true },
    });
    const services = await tx.service.findMany({ where: { tenantId }, select: { id: true, name: true } });
    const location = await tx.location.findFirst({ where: { tenantId }, select: { id: true } });
    return { stylists, services, locationId: location?.id ?? null };
  });
  if (!directory.locationId) return 0;
  const planned = planImport(
    {
      appointments: rows.map((row, index) => ({ ...row, row: index + 1 })),
      errors: [],
    },
    directory.stylists,
    directory.services,
  );
  if (planned.plans.length === 0) return 0;
  return persistPlans(tenantId, directory.locationId, planned.plans, "meevo", null);
}
