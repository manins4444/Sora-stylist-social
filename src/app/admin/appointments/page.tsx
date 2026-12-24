import { isWalkInProvider } from "@/lib/capture/walk-in";
import { decryptString } from "@/lib/crypto";
import { formatSalonTime } from "@/lib/dates";
import { displayFirstName } from "@/lib/privacy";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";
import { DateTime } from "luxon";
import { redirect } from "next/navigation";
import { SALON_TZ } from "@/lib/salon";

export const dynamic = "force-dynamic";

export default async function AppointmentsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const start = DateTime.now().setZone(SALON_TZ).startOf("day").toJSDate();
  const end = DateTime.now().setZone(SALON_TZ).plus({ days: 7 }).endOf("day").toJSDate();
  const rows = await withTenant(session.tenantId, (tx) =>
    tx.appointment.findMany({
      where: { tenantId: session.tenantId, startAt: { gte: start, lt: end } },
      include: { stylist: true, service: true, captureJob: { include: { posts: { select: { status: true } } } } },
      orderBy: { startAt: "asc" },
      take: 200,
    }),
  );
  return (
    <main>
      <h2>Appointments</h2>
      <p className="muted">Next 7 days. Client last names are not stored.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Stylist</th>
              <th>Client</th>
              <th>Service</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const shared = row.captureJob?.posts.some((post) => post.status === "handed_off" || post.status === "downloaded");
              const name = row.piiRedacted ? null : decryptString(row.clientFirstNameEnc);
              return (
                <tr key={row.id}>
                  <td>
                    {formatSalonTime(row.startAt)}
                    <div className="muted">{DateTime.fromJSDate(row.startAt).setZone(SALON_TZ).toFormat("ccc LLL d")}</div>
                  </td>
                  <td>{row.stylist.displayName}</td>
                  <td>{displayFirstName(name)}</td>
                  <td>{row.service.name}</td>
                  <td>{shared ? "Shared" : isWalkInProvider(row.provider) ? "Walk-in" : row.status}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
