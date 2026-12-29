import { syncMeevoToday } from "@/lib/booking/sync-meevo";
import { isWalkInProvider } from "@/lib/capture/walk-in";
import { pickCurrentVisit } from "@/lib/today/current-visit";
import { decryptString } from "@/lib/crypto";
import { formatSalonTime, todayRange } from "@/lib/dates";
import { displayFirstName } from "@/lib/privacy";
import { dispatchDuePrompts, redactExpiredNames } from "@/lib/prompts/dispatch";
import { isUpNext, promptDueAt } from "@/lib/scheduling/t15";
import type { SessionPayload } from "@/lib/session-token";
import { withTenant } from "@/lib/with-tenant";

export type TodayCard = {
  id: string;
  time: string;
  name: string;
  service: string;
  status: string;
  hasBefore: boolean;
  shared: boolean;
  upNext: boolean;
  due: boolean;
};

export type TodayBook = {
  label: string;
  stylistName: string;
  staffCode: string;
  role: SessionPayload["role"];
  services: string[];
  upcoming: TodayCard[];
  appointments: TodayCard[];
  currentVisit: { appointmentId: string; clientFirstName: string; serviceName: string } | null;
  shareReminder: { appointmentId: string; title: string; body: string } | null;
};

export function appointmentActionLabel(card: Pick<TodayCard, "status" | "shared" | "hasBefore">): string {
  if (card.status === "cancelled") return "Cancelled";
  if (card.shared) return "Shared";
  if (card.hasBefore) return "Add the after";
  return "Before photo";
}

export async function loadTodayBook(session: SessionPayload, now = new Date()): Promise<TodayBook> {
  await redactExpiredNames(session.tenantId);
  await dispatchDuePrompts(session.tenantId).catch(() => undefined);
  await syncMeevoToday(session.tenantId, now).catch(() => undefined);
  const range = todayRange(now);
  const { rows, services, notice } = await withTenant(session.tenantId, async (tx) => {
    const appointments = await tx.appointment.findMany({
      where: {
        tenantId: session.tenantId,
        stylistId: session.stylistId,
        startAt: { gte: range.start, lt: range.end },
      },
      include: {
        service: true,
        captureJob: {
          include: {
            media: { select: { kind: true, deletedAt: true, byteSize: true } },
            posts: { select: { status: true } },
          },
        },
      },
      orderBy: { startAt: "asc" },
    });
    const notice = await tx.appNotice.findFirst({
      where: { tenantId: session.tenantId, stylistId: session.stylistId, href: { startsWith: "/capture/" } },
      orderBy: { createdAt: "desc" },
    });
    const serviceRows = await tx.service.findMany({
      where: { tenantId: session.tenantId, isVisual: true },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    return { rows: appointments, services: serviceRows.map((item) => item.name), notice };
  });

  const appointments = rows.map((row) => {
    const media = row.captureJob?.media ?? [];
    const hasBefore = media.some((item) => item.kind === "before" && !item.deletedAt && item.byteSize > 0);
    const shared = (row.captureJob?.posts ?? []).some((post) => post.status === "handed_off" || post.status === "downloaded");
    const name = row.piiRedacted ? null : decryptString(row.clientFirstNameEnc);
    const due = now.getTime() >= promptDueAt(row.startAt).getTime();
    return {
      id: row.id,
      time: isWalkInProvider(row.provider) ? "Walk-in" : formatSalonTime(row.startAt),
      name: displayFirstName(name),
      service: row.service.name,
      status: row.status,
      hasBefore,
      shared,
      upNext: isUpNext({ startAt: row.startAt, status: row.status, hasBefore, now }),
      due,
    };
  });

  const current = pickCurrentVisit(
    rows.map((row) => ({
      id: row.id,
      startAt: row.startAt,
      status: row.status,
      clientFirstName: row.piiRedacted ? "" : displayFirstName(decryptString(row.clientFirstNameEnc)),
      serviceName: row.service.name,
      walkIn: isWalkInProvider(row.provider),
      hasBefore: (row.captureJob?.media ?? []).some((item) => item.kind === "before" && !item.deletedAt && item.byteSize > 0),
    })),
    now,
  );

  return {
    label: range.label,
    stylistName: session.name,
    staffCode: session.staffCode,
    role: session.role,
    services,
    upcoming: appointments.filter((card) => card.upNext),
    appointments,
    currentVisit: current
      ? { appointmentId: current.id, clientFirstName: current.clientFirstName, serviceName: current.serviceName }
      : null,
    shareReminder: (() => {
      const appointmentId = notice?.href.startsWith("/capture/") ? notice.href.slice("/capture/".length) : "";
      const card = appointments.find((item) => item.id === appointmentId);
      if (!notice || !appointmentId || !card || card.shared) return null;
      return { appointmentId, title: notice.title, body: notice.body };
    })(),
  };
}
