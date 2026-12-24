import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { PushOptIn } from "@/components/PushOptIn";
import { WalkInCapture } from "@/components/WalkInCapture";
import { isWalkInProvider } from "@/lib/capture/walk-in";
import { decryptString } from "@/lib/crypto";
import { formatSalonTime, todayRange } from "@/lib/dates";
import { displayFirstName } from "@/lib/privacy";
import { dispatchDuePrompts, redactExpiredNames } from "@/lib/prompts/dispatch";
import { isUpNext, promptDueAt } from "@/lib/scheduling/t15";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "manager") redirect("/admin");
  await redactExpiredNames(session.tenantId);
  await dispatchDuePrompts(session.tenantId).catch(() => undefined);
  const range = todayRange();
  const now = new Date();
  const { rows, services } = await withTenant(session.tenantId, async (tx) => {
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
    const serviceRows = await tx.service.findMany({
      where: { tenantId: session.tenantId, isVisual: true },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    return { rows: appointments, services: serviceRows.map((item) => item.name) };
  });

  const cards = rows.map((row) => {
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
  const upcoming = cards.filter((card) => card.upNext);

  return (
    <main className="app-narrow">
      <header className="topbar">
        <div>
          <p className="eyebrow">Salon Sora</p>
          <h1>Today</h1>
        </div>
        <LogoutButton />
      </header>
      <p className="lede">{range.label}</p>
      <p>{session.name}</p>
      <WalkInCapture services={services} />
      <PushOptIn />
      <section>
        <h2>Up next</h2>
        {upcoming.length === 0 ? <p className="muted">No photo reminder due right now.</p> : null}
        {upcoming.map((card) => (
          <Link key={card.id} className="card card-hot" href={`/capture/${card.id}`}>
            <p className="time">{card.time}</p>
            <strong>{card.due ? `Take a before photo of ${card.name}` : `${card.name} is coming up`}</strong>
            <p>{card.service}</p>
          </Link>
        ))}
      </section>
      <section>
        <h2>Today</h2>
        {cards.length === 0 ? <p className="muted">No appointments on your book today.</p> : null}
        {cards.map((card) => {
          const label = card.status === "cancelled" ? "Cancelled" : card.shared ? "Shared" : card.hasBefore ? "Add the after" : "Before photo";
          const href = card.status === "cancelled" ? undefined : `/capture/${card.id}`;
          const body = (
            <>
              <div className="time">{card.time}</div>
              <div>
                <strong>{card.name}</strong>
                <div>{card.service}</div>
              </div>
              <span className={card.upNext ? "chip chip-now" : "chip"}>{label}</span>
            </>
          );
          return href ? (
            <Link key={card.id} className="appt" href={href}>
              {body}
            </Link>
          ) : (
            <div key={card.id} className="appt">
              {body}
            </div>
          );
        })}
      </section>
    </main>
  );
}
