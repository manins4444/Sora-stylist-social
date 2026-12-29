import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { MeevoApiConnector } from "@/lib/booking/connector";
import { namesMatch, parseAppointmentFile, planImport } from "@/lib/booking/csv-import";

const stylists = [
  { id: "stylist-alicia", displayName: "Alicia Vega" },
  { id: "stylist-jordan", displayName: "Jordan Hale" },
  { id: "stylist-priya", displayName: "Priya Shah" },
];
const services = [
  { id: "service-balayage", name: "Full Balayage" },
  { id: "service-highlights", name: "Highlights" },
  { id: "service-blowout", name: "Blowout" },
];

describe("Meevo CSV and Excel import", () => {
  it("reads the sample report, keeps first names, and reports a bad row", () => {
    const bytes = readFileSync("samples/meevo-appointments.sample.csv");
    const report = parseAppointmentFile(bytes, "meevo-appointments.sample.csv", "America/New_York");
    expect(report.errors.some((error) => error.message.includes("date"))).toBe(true);
    const planned = planImport(report, stylists, services);
    const names = planned.plans.map((row) => row.clientFirstName);
    expect(names).toEqual(["Maya", "Chris", "Sam"]);
    expect(JSON.stringify(planned)).not.toContain("Ellison");
    expect(JSON.stringify(planned)).not.toContain("Nguyen");
    expect(JSON.stringify(planned)).not.toContain("Patel");
    const maya = planned.plans[0];
    expect(maya?.startAt.toISOString()).toBe("2026-12-01T15:00:00.000Z");
    expect(maya?.status).toBe("booked");
    expect(maya?.stylistId).toBe("stylist-alicia");
    expect(planned.plans.find((row) => row.clientFirstName === "Sam")?.status).toBe("cancelled");
  });

  it("reads an xlsx export in Eastern time and matches Last, First", () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Meevo Appointment Report"],
      [],
      ["Appointment Date", "Start Time", "Employee", "Service", "Client", "Status", "Appointment ID", "Client ID"],
      ["06/15/2026", "2:00 PM", "Vega, Alicia", "Gloss treatment", "Elena Brooks", "Checked in", "XLS-1", "C-9"],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Appointments");
    const bytes = Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
    const report = parseAppointmentFile(bytes, "appointments.xlsx", "America/New_York");
    expect(report.errors).toEqual([]);
    expect(report.appointments[0]?.clientFirstName).toBe("Elena");
    expect(report.appointments[0]?.startAt.toISOString()).toBe("2026-06-15T18:00:00.000Z");
    expect(report.appointments[0]?.status).toBe("checked_in");
    expect(namesMatch("Vega, Alicia", "Alicia Vega")).toBe(true);
    const planned = planImport(report, stylists, services);
    expect(planned.plans[0]?.serviceId).toBeNull();
    expect(planned.plans[0]?.serviceName).toBe("Gloss treatment");
    expect(planned.plans[0]?.stylistId).toBe("stylist-alicia");
  });

  it("leaves the live Meevo API as a stub", async () => {
    const connector = new MeevoApiConnector({});
    const status = await connector.connect();
    expect(status.ok).toBe(false);
    expect(status.message).toMatch(/Meevo|report/i);
    await expect(connector.listAppointments({ from: new Date(), to: new Date() })).rejects.toThrow(/report|configured/i);
  });
});
