import { sameDayOffset } from "@/lib/dates";
import type { CanonicalAppointment } from "@/lib/booking/connector";

export type DemoStylist = {
  staffCode: string;
  displayName: string;
  igHandle: string;
  pin: string;
  role: "stylist" | "manager";
};

/** Fictional staff. PINs are demo-only and must be replaced before a real salon uses the app. */
export const DEMO_STAFF: DemoStylist[] = [
  { staffCode: "alicia", displayName: "Alicia Vega", igHandle: "hairbyalicia", pin: "2580", role: "stylist" },
  { staffCode: "jordan", displayName: "Jordan Hale", igHandle: "jordanhale.hair", pin: "3691", role: "stylist" },
  { staffCode: "priya", displayName: "Priya Shah", igHandle: "priyashah.color", pin: "1470", role: "stylist" },
  { staffCode: "test", displayName: "Test Stylist", igHandle: "", pin: "2468", role: "stylist" },
  { staffCode: "mani", displayName: "Mani Suri", igHandle: "salonsora", pin: "8024", role: "manager" },
];

export const DEMO_SERVICES = ["Full Balayage", "Haircut", "Gloss", "Highlights", "Blowout"];

export function demoAppointments(now = new Date()): CanonicalAppointment[] {
  return [
    {
      externalId: "demo-noah",
      stylistName: "Alicia Vega",
      serviceName: "Gloss",
      clientFirstName: "Noah",
      clientExternalId: "demo-client-noah",
      startAt: sameDayOffset(now, -90),
      status: "booked",
      provider: "demo",
    },
    {
      externalId: "demo-maya",
      stylistName: "Alicia Vega",
      serviceName: "Full Balayage",
      clientFirstName: "Maya",
      clientExternalId: "demo-client-maya",
      startAt: sameDayOffset(now, 12),
      status: "booked",
      provider: "demo",
    },
    {
      externalId: "demo-elena",
      stylistName: "Alicia Vega",
      serviceName: "Haircut",
      clientFirstName: "Elena",
      clientExternalId: "demo-client-elena",
      startAt: sameDayOffset(now, 150),
      status: "booked",
      provider: "demo",
    },
    {
      externalId: "demo-chris",
      stylistName: "Jordan Hale",
      serviceName: "Highlights",
      clientFirstName: "Chris",
      clientExternalId: "demo-client-chris",
      startAt: sameDayOffset(now, 90),
      status: "booked",
      provider: "demo",
    },
    {
      externalId: "demo-sam",
      stylistName: "Priya Shah",
      serviceName: "Blowout",
      clientFirstName: "Sam",
      clientExternalId: "demo-client-sam",
      startAt: sameDayOffset(now, 200),
      status: "booked",
      provider: "demo",
    },
  ];
}
