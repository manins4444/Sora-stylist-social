import { DateTime } from "luxon";
import * as XLSX from "xlsx";
import { isAppointmentStatus, type AppointmentStatus } from "@/lib/scheduling/t15";

export type ParsedAppointment = {
  row: number;
  externalId: string;
  stylistName: string;
  serviceName: string;
  clientFirstName: string;
  clientExternalId: string | null;
  startAt: Date;
  status: AppointmentStatus;
};

export type RowError = { row: number; message: string };

export type ParsedReport = {
  appointments: ParsedAppointment[];
  errors: RowError[];
};

const ALIASES: Record<string, string[]> = {
  date: ["date", "appointment date", "appt date", "appointmentdate"],
  time: ["time", "start time", "appointment time", "starttime"],
  datetime: ["start", "start datetime", "appointment start", "startdatetime", "appointment datetime"],
  stylist: ["employee", "service provider", "stylist", "staff", "provider", "employee name", "provider name"],
  service: ["service", "service name", "servicename"],
  client: ["client", "client name", "client first name", "first name", "clientname"],
  status: ["status", "appointment status"],
  externalId: ["appointment id", "appt id", "id", "confirmation", "confirmation number", "appointmentid"],
  clientId: ["client id", "clientid"],
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function indexHeaders(headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  headers.forEach((header, index) => {
    const name = normalizeHeader(header);
    for (const [key, aliases] of Object.entries(ALIASES)) {
      if (aliases.includes(name) && map[key] === undefined) map[key] = index;
    }
  });
  return map;
}

function looksLikeHeader(cells: string[]): boolean {
  const mapped = indexHeaders(cells);
  const hasWhen = mapped.date !== undefined || mapped.time !== undefined || mapped.datetime !== undefined;
  return mapped.stylist !== undefined && mapped.service !== undefined && hasWhen;
}

export function firstNameOnly(value: string): string {
  const cleaned = value.replace(/[,"]/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.split(/\s+/)[0] ?? "";
}

export function namesMatch(candidate: string, displayName: string): boolean {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const left = norm(candidate);
  const right = norm(displayName);
  if (!left || !right) return false;
  if (left === right) return true;
  const parts = left.split(" ");
  if (parts.length === 2 && `${parts[1]} ${parts[0]}` === right) return true;
  return false;
}

const DATE_FORMATS = ["M/d/yyyy", "M/d/yy", "yyyy-MM-dd", "yyyy/M/d", "d-MMM-yyyy", "MMM d, yyyy"];
const TIME_FORMATS = ["h:mm a", "h:mm:ss a", "H:mm", "HH:mm", "H:mm:ss", "HH:mm:ss"];

function parseZoned(value: string, zone: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const iso = DateTime.fromISO(trimmed, { setZone: true });
    return iso.isValid ? iso.toUTC().toJSDate() : null;
  }
  const isoLocal = DateTime.fromISO(trimmed, { zone });
  if (isoLocal.isValid && trimmed.includes("T")) return isoLocal.toJSDate();
  for (const format of [...DATE_FORMATS.flatMap((date) => TIME_FORMATS.map((time) => `${date} ${time}`)), ...DATE_FORMATS]) {
    const parsed = DateTime.fromFormat(trimmed, format, { zone, locale: "en-US" });
    if (parsed.isValid) return parsed.toJSDate();
  }
  return null;
}

function combineDateAndTime(date: string, time: string, zone: string): Date | null {
  const dateTrim = date.trim();
  const timeTrim = time.trim();
  if (dateTrim && timeTrim) {
    for (const dateFormat of DATE_FORMATS) {
      for (const timeFormat of TIME_FORMATS) {
        const parsed = DateTime.fromFormat(`${dateTrim} ${timeTrim}`, `${dateFormat} ${timeFormat}`, { zone, locale: "en-US" });
        if (parsed.isValid) return parsed.toJSDate();
      }
    }
  }
  if (dateTrim && !timeTrim) return parseZoned(dateTrim, zone);
  return null;
}

export function normalizeStatus(raw: string): AppointmentStatus | null {
  const value = raw.trim().toLowerCase();
  if (!value) return "booked";
  if (["booked", "scheduled", "confirmed", "booked online"].includes(value)) return "booked";
  if (["checked in", "checked-in", "arrived"].includes(value)) return "checked_in";
  if (["complete", "completed", "checked out", "checked-out"].includes(value)) return "completed";
  if (["cancelled", "canceled", "no show", "no-show"].includes(value)) return "cancelled";
  return isAppointmentStatus(value) ? value : null;
}

function cell(row: string[], index: number | undefined): string {
  if (index === undefined) return "";
  return (row[index] ?? "").trim();
}

export function parseAppointmentMatrix(matrix: string[][], zone: string): ParsedReport {
  let headerIndex = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    if (looksLikeHeader(matrix[i] ?? [])) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex === -1) {
    return { appointments: [], errors: [{ row: 1, message: "Could not find a header row with employee, service, and date." }] };
  }
  const headers = matrix[headerIndex] ?? [];
  const mapped = indexHeaders(headers);
  const appointments: ParsedAppointment[] = [];
  const errors: RowError[] = [];
  for (let i = headerIndex + 1; i < matrix.length; i += 1) {
    const row = matrix[i] ?? [];
    const spreadsheetRow = i + 1;
    if (row.every((value) => !value.trim())) continue;
    const stylistName = cell(row, mapped.stylist);
    const serviceName = cell(row, mapped.service);
    const clientRaw = cell(row, mapped.client);
    const clientFirstName = firstNameOnly(clientRaw);
    const status = normalizeStatus(cell(row, mapped.status));
    const date = cell(row, mapped.date);
    const time = cell(row, mapped.time);
    const datetime = cell(row, mapped.datetime);
    const startAt = datetime ? parseZoned(datetime, zone) : combineDateAndTime(date, time, zone);
    if (!stylistName || !serviceName || !clientFirstName || !startAt || !status) {
      const missing = [
        !stylistName ? "employee" : "",
        !serviceName ? "service" : "",
        !clientFirstName ? "client first name" : "",
        !startAt ? "date and time" : "",
        !status ? "status" : "",
      ].filter(Boolean);
      errors.push({ row: spreadsheetRow, message: `Check the ${missing.join(", ")}.` });
      continue;
    }
    if (/@/.test(clientFirstName) || /\d{3,}/.test(clientFirstName)) {
      errors.push({ row: spreadsheetRow, message: "The client column should be a first name, not a phone or email." });
      continue;
    }
    const providedId = cell(row, mapped.externalId);
    const externalId = providedId || `csv:${startAt.toISOString()}:${stylistName}:${clientFirstName}`.toLowerCase();
    appointments.push({
      row: spreadsheetRow,
      externalId,
      stylistName,
      serviceName,
      clientFirstName,
      clientExternalId: cell(row, mapped.clientId) || null,
      startAt,
      status,
    });
  }
  return { appointments, errors };
}

export function readTabularFile(bytes: Buffer, filename: string): string[][] {
  const workbook = XLSX.read(bytes, { type: "buffer", raw: false, cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, { header: 1, raw: false, defval: "" });
  return rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
}

export function parseAppointmentFile(bytes: Buffer, filename: string, zone: string): ParsedReport {
  const lower = filename.toLowerCase();
  if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
    return { appointments: [], errors: [{ row: 1, message: "Upload a CSV or Excel file." }] };
  }
  return parseAppointmentMatrix(readTabularFile(bytes, filename), zone);
}

export type KnownStylist = { id: string; displayName: string };
export type KnownService = { id: string; name: string };

export type ImportPlanItem = {
  row: number;
  stylistId: string;
  serviceName: string;
  serviceId: string | null;
  externalId: string;
  startAt: Date;
  status: AppointmentStatus;
  clientFirstName: string;
  clientExternalId: string | null;
};

export function planImport(
  report: ParsedReport,
  stylists: KnownStylist[],
  services: KnownService[],
): { plans: ImportPlanItem[]; errors: RowError[] } {
  const plans: ImportPlanItem[] = [];
  const errors = [...report.errors];
  for (const row of report.appointments) {
    const stylist = stylists.find((item) => namesMatch(row.stylistName, item.displayName));
    if (!stylist) {
      errors.push({ row: row.row, message: `No stylist named ${row.stylistName.split(" ")[0] ?? "that"}. Add them first.` });
      continue;
    }
    const service = services.find((item) => item.name.trim().toLowerCase() === row.serviceName.trim().toLowerCase());
    plans.push({
      row: row.row,
      stylistId: stylist.id,
      serviceName: service?.name ?? row.serviceName.trim(),
      serviceId: service?.id ?? null,
      externalId: row.externalId,
      startAt: row.startAt,
      status: row.status,
      clientFirstName: row.clientFirstName,
      clientExternalId: row.clientExternalId,
    });
  }
  return { plans, errors };
}
