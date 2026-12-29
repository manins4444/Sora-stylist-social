export type CalendarVisit = {
  id: string;
  startAt: Date;
  status: string;
  clientFirstName: string;
  serviceName: string;
  walkIn: boolean;
  hasBefore: boolean;
};

export function pickCurrentVisit(visits: CalendarVisit[], now: Date): CalendarVisit | null {
  const open = visits.filter((visit) => !visit.walkIn && visit.status !== "cancelled" && visit.clientFirstName);
  if (open.length === 0) return null;
  const scored = open
    .map((visit) => {
      const delta = visit.startAt.getTime() - now.getTime();
      const minutes = delta / 60000;
      const inChair = minutes <= 15 && minutes >= -120;
      const soon = minutes > 15 && minutes <= 45;
      const unfinished = !visit.hasBefore;
      return { visit, minutes, rank: inChair ? 0 : soon ? 1 : unfinished && minutes > -180 && minutes < 180 ? 2 : 9 };
    })
    .filter((item) => item.rank < 9)
    .sort((a, b) => a.rank - b.rank || Math.abs(a.minutes) - Math.abs(b.minutes));
  return scored[0]?.visit ?? null;
}
