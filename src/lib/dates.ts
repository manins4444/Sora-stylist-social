import { DateTime } from "luxon";
import { SALON_TZ } from "@/lib/salon";

export function salonNow(now = new Date(), zone = SALON_TZ): DateTime {
  return DateTime.fromJSDate(now).setZone(zone);
}

export function todayRange(now = new Date(), zone = SALON_TZ): { start: Date; end: Date; label: string } {
  const start = salonNow(now, zone).startOf("day");
  return {
    start: start.toJSDate(),
    end: start.plus({ days: 1 }).toJSDate(),
    label: start.toFormat("cccc, LLLL d"),
  };
}

export function weekRange(now = new Date(), zone = SALON_TZ): { start: Date; end: Date; label: string } {
  const start = salonNow(now, zone).startOf("week");
  const end = start.plus({ weeks: 1 });
  return {
    start: start.toJSDate(),
    end: end.toJSDate(),
    label: `${start.toFormat("LLL d")} – ${end.minus({ days: 1 }).toFormat("LLL d")}`,
  };
}

export function formatSalonTime(value: Date, zone = SALON_TZ): string {
  return DateTime.fromJSDate(value).setZone(zone).toFormat("h:mm a");
}

export function sameDayOffset(now: Date, minutes: number, zone = SALON_TZ): Date {
  const base = salonNow(now, zone);
  let next = base.plus({ minutes });
  if (next.toISODate() !== base.toISODate()) {
    next = minutes < 0 ? base.startOf("day").plus({ minutes: 20 }) : base.endOf("day").minus({ minutes: 2 });
  }
  return next.toJSDate();
}
