import bcrypt from "bcryptjs";
import { SALON, DEFAULT_SETTINGS } from "@/lib/salon";
import { DEMO_SERVICES, DEMO_STAFF, demoAppointments } from "@/lib/demo/schedule";
import { saveAppointment } from "@/lib/booking/persist";
import { estimatedTicketCents } from "@/lib/reports/recommend";
import { prisma } from "@/lib/db";
import { withTenant } from "@/lib/with-tenant";

function ticketFor(serviceName: string): number {
  return estimatedTicketCents(serviceName, 0);
}

export async function ensureDemoData(now = new Date()): Promise<{ tenantId: string }> {
  const tenant = await prisma.tenant.upsert({
    where: { slug: SALON.slug },
    create: {
      slug: SALON.slug,
      name: SALON.name,
      timezone: SALON.timezone,
      city: SALON.city,
      bookingUrl: SALON.bookingUrl,
      voiceProfile: SALON.voice,
      settingsJson: DEFAULT_SETTINGS,
    },
    update: {
      name: SALON.name,
      timezone: SALON.timezone,
      city: SALON.city,
    },
  });
  const location = await prisma.location.findFirst({ where: { tenantId: tenant.id, name: SALON.name } });
  const salon = location
    ? await prisma.location.update({
        where: { id: location.id },
        data: { timezone: SALON.timezone, bookingUrl: SALON.bookingUrl },
      })
    : await prisma.location.create({
        data: { tenantId: tenant.id, name: SALON.name, timezone: SALON.timezone, bookingUrl: SALON.bookingUrl },
      });

  await withTenant(tenant.id, async (tx) => {
    for (const serviceName of DEMO_SERVICES) {
      await tx.service.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: serviceName } },
        create: { tenantId: tenant.id, name: serviceName, isVisual: true, leadMinutes: 15, ticketCents: ticketFor(serviceName) },
        update: { isVisual: true, ticketCents: ticketFor(serviceName) },
      });
    }
    for (const staff of DEMO_STAFF) {
      const existing = await tx.stylist.findUnique({
        where: { tenantId_staffCode: { tenantId: tenant.id, staffCode: staff.staffCode } },
      });
      if (!existing) {
        await tx.stylist.create({
          data: {
            tenantId: tenant.id,
            locationId: salon.id,
            staffCode: staff.staffCode,
            displayName: staff.displayName,
            igHandle: staff.igHandle,
            pinHash: await bcrypt.hash(staff.pin, 10),
            role: staff.role,
            active: true,
            onboardedAt: new Date(),
          },
        });
      } else {
        await tx.stylist.update({
          where: { id: existing.id },
          data: { displayName: staff.displayName, igHandle: staff.igHandle, role: staff.role, locationId: salon.id },
        });
      }
    }
    const stylists = await tx.stylist.findMany({ where: { tenantId: tenant.id } });
    const services = await tx.service.findMany({ where: { tenantId: tenant.id } });
    for (const visit of demoAppointments(now)) {
      const stylist = stylists.find((item) => item.displayName === visit.stylistName);
      const service = services.find((item) => item.name === visit.serviceName);
      if (!stylist || !service) continue;
      await saveAppointment(tx, {
        tenantId: tenant.id,
        locationId: salon.id,
        stylistId: stylist.id,
        serviceId: service.id,
        externalId: visit.externalId,
        provider: "demo",
        startAt: visit.startAt,
        status: visit.status,
        clientFirstName: visit.clientFirstName,
        clientExternalId: visit.clientExternalId,
        resetPrompt: true,
      });
    }
  });
  return { tenantId: tenant.id };
}
