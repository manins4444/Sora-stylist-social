export const DEFAULT_LEAD_MINUTES = 15;

export type AppointmentStatus = "booked" | "checked_in" | "completed" | "cancelled";

const PROMPTABLE: ReadonlySet<AppointmentStatus> = new Set(["booked", "checked_in"]);

export function isAppointmentStatus(value: string): value is AppointmentStatus {
  switch (value) {
    case "booked":
    case "checked_in":
    case "completed":
    case "cancelled":
      return true;
    default:
      return false;
  }
}

export function promptDueAt(startAt: Date, leadMinutes = DEFAULT_LEAD_MINUTES): Date {
  return new Date(startAt.getTime() - leadMinutes * 60 * 1000);
}

export function beforePhotoPrompt(firstName: string | null | undefined): string {
  const trimmed = firstName?.trim() ?? "";
  const first = trimmed.split(/\s+/)[0] ?? "";
  if (!first) return "Take a before photo of your next client";
  return `Take a before photo of ${first}`;
}

export function shouldSendPrompt(input: {
  startAt: Date;
  status: string;
  sentAt: Date | null;
  now: Date;
  leadMinutes?: number;
}): boolean {
  if (input.sentAt) return false;
  if (!isAppointmentStatus(input.status) || !PROMPTABLE.has(input.status)) return false;
  const due = promptDueAt(input.startAt, input.leadMinutes ?? DEFAULT_LEAD_MINUTES);
  const lateCutoff = new Date(input.startAt.getTime() + 60 * 60 * 1000);
  return input.now.getTime() >= due.getTime() && input.now.getTime() <= lateCutoff.getTime();
}

/**
 * In-app list shown even when notification permission is denied.
 * Visible from 45 minutes before the visit until 30 minutes after it starts,
 * until a before photo exists.
 */
export function isUpNext(input: { startAt: Date; status: string; hasBefore: boolean; now: Date }): boolean {
  if (input.hasBefore) return false;
  if (!isAppointmentStatus(input.status) || !PROMPTABLE.has(input.status)) return false;
  const windowStart = input.startAt.getTime() - 45 * 60 * 1000;
  const windowEnd = input.startAt.getTime() + 30 * 60 * 1000;
  return input.now.getTime() >= windowStart && input.now.getTime() <= windowEnd;
}

export function nextDispatch(input: {
  startAt: Date;
  status: string;
  existing: { dueAt: Date; sentAt: Date | null } | null;
  now: Date;
  leadMinutes?: number;
}): { dueAt: Date; sentAt: Date | null } {
  const dueAt = promptDueAt(input.startAt, input.leadMinutes ?? DEFAULT_LEAD_MINUTES);
  if (!input.existing) return { dueAt, sentAt: null };
  const moved = input.existing.dueAt.getTime() !== dueAt.getTime();
  const stillUpcoming = dueAt.getTime() > input.now.getTime();
  const promptable = isAppointmentStatus(input.status) && (input.status === "booked" || input.status === "checked_in");
  if (moved && stillUpcoming && promptable) return { dueAt, sentAt: null };
  return { dueAt, sentAt: input.existing.sentAt };
}
