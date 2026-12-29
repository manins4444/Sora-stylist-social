import type { CanonicalAppointment } from "@/lib/booking/connector";
import type { AppointmentStatus } from "@/lib/scheduling/t15";

export type MeevoConfig = {
  appId: string;
  appSecret: string;
  tenantId: string;
  locationId: string;
  apiBase: string;
  tokenUrl: string;
};

export function meevoConfig(): MeevoConfig | null {
  const appId = process.env.MEEVO_APP_ID?.trim() ?? "";
  const appSecret = process.env.MEEVO_APP_SECRET?.trim() ?? "";
  const tenantId = process.env.MEEVO_TENANT_ID?.trim() ?? "";
  const locationId = process.env.MEEVO_LOCATION_ID?.trim() ?? "";
  if (!appId || !appSecret || !tenantId || !locationId) return null;
  return {
    appId,
    appSecret,
    tenantId,
    locationId,
    apiBase: (process.env.MEEVO_API_BASE ?? "https://d18devpub.meevodev.com").replace(/\/$/, ""),
    tokenUrl: process.env.MEEVO_TOKEN_URL ?? "https://d18devmarketplace.meevodev.com/oauth2/token",
  };
}

export function meevoRequirements(): string {
  return "Meevo has an official Public API, but it is not a stylist sign-in. Millennium Systems issues an App ID and App Secret after an NDA, a Subscriber Agreement, and a signed quote. The salon tenant and location must be entitled, and production access is separate from the sandbox. There is no Meevo password login for stylists. Until those credentials are issued, keep importing the appointment report.";
}

type TokenCache = { token: string; expiresAt: number };
let cached: TokenCache | null = null;

export async function meevoToken(config: MeevoConfig): Promise<string> {
  if (cached && cached.expiresAt - Date.now() > 60_000) return cached.token;
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: config.appId, client_secret: config.appSecret }),
  });
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!response.ok || !data.access_token) throw new Error("Meevo did not accept the salon API credentials.");
  cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function firstName(value: string): string {
  return value.trim().split(/\s+/)[0] ?? "";
}

function statusOf(value: string): AppointmentStatus {
  const clean = value.toLowerCase();
  if (clean.includes("cancel")) return "cancelled";
  if (clean.includes("complete") || clean.includes("check")) return "checked_in";
  return "booked";
}

function rowsOf(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  for (const key of ["data", "items", "appointments", "Data"]) {
    if (Array.isArray(record[key])) return rowsOf(record[key]);
  }
  return [];
}

export function mapMeevoAppointment(row: Record<string, unknown>, index: number): CanonicalAppointment | null {
  const services = Array.isArray(row.appointmentServices) ? row.appointmentServices : Array.isArray(row.services) ? row.services : [];
  const service = (services[0] && typeof services[0] === "object" ? services[0] : row) as Record<string, unknown>;
  const startRaw = text(service.startDateTime) || text(service.startTime) || text(row.startDateTime) || text(row.appointmentDate);
  const startAt = startRaw ? new Date(startRaw) : null;
  if (!startAt || Number.isNaN(startAt.getTime())) return null;
  const stylistName =
    text(service.employeeName) ||
    text(row.employeeName) ||
    [text(service.employeeFirstName), text(service.employeeLastName)].filter(Boolean).join(" ") ||
    text(row.employee);
  const serviceName = text(service.serviceName) || text(service.serviceDisplayName) || text(row.serviceName) || "Appointment";
  const client = text(row.clientFirstName) || text(service.clientFirstName) || firstName(text(row.clientName) || text(service.clientName));
  const externalId = text(service.appointmentServiceId) || text(row.appointmentId) || text(row.id) || `meevo-${index}`;
  if (!stylistName || !client) return null;
  return {
    externalId,
    stylistName,
    serviceName,
    clientFirstName: firstName(client),
    clientExternalId: text(row.clientId) || text(service.clientId) || null,
    startAt,
    status: statusOf(text(row.status) || text(service.status) || "booked"),
    provider: "meevo",
  };
}

export async function listMeevoAppointments(config: MeevoConfig, from: Date, to: Date): Promise<CanonicalAppointment[]> {
  const token = await meevoToken(config);
  const found: CanonicalAppointment[] = [];
  for (let page = 0; page < 8; page += 1) {
    const url = new URL(`${config.apiBase}/v1/appointment`);
    url.searchParams.set("TenantId", config.tenantId);
    url.searchParams.set("LocationId", config.locationId);
    url.searchParams.set("StartDate", from.toISOString().slice(0, 10));
    url.searchParams.set("EndDate", to.toISOString().slice(0, 10));
    url.searchParams.set("PageNumber", String(page));
    url.searchParams.set("ItemsPerPage", "100");
    const response = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } });
    if (response.status === 404) break;
    if (!response.ok) throw new Error("Meevo could not read appointments.");
    const payload = (await response.json()) as unknown;
    const rows = rowsOf(payload);
    rows.forEach((row, index) => {
      const mapped = mapMeevoAppointment(row, page * 100 + index);
      if (mapped && mapped.startAt >= from && mapped.startAt < to) found.push(mapped);
    });
    if (rows.length < 100) break;
  }
  return found;
}
