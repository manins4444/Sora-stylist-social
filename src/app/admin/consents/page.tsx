import { WithdrawButton } from "@/components/AdminForms";
import { decryptString } from "@/lib/crypto";
import { displayFirstName } from "@/lib/privacy";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";
import { DateTime } from "luxon";
import { redirect } from "next/navigation";
import { SALON_TZ } from "@/lib/salon";

export const dynamic = "force-dynamic";

export default async function ConsentsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const rows = await withTenant(session.tenantId, (tx) =>
    tx.consent.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { signedAt: "desc" },
      take: 100,
      include: {
        captureJob: {
          include: {
            appointment: true,
            stylist: true,
            edits: { select: { kind: true, paramsJson: true, pipelineVersion: true, createdAt: true } },
            posts: { select: { status: true } },
          },
        },
      },
    }),
  );
  return (
    <main>
      <h2>Consent ledger</h2>
      <p className="muted">Append-only. A withdrawal deletes stored photos and stops new shares.</p>
      <div className="stack">
        {rows.map((row) => {
          const appointment = row.captureJob.appointment;
          const name = appointment.piiRedacted ? null : decryptString(appointment.clientFirstNameEnc);
          const scope = row.scopeJson && typeof row.scopeJson === "object" ? (row.scopeJson as { likeness?: string }) : {};
          const latest = (kind: string) =>
            row.captureJob.edits
              .filter((edit) => edit.kind === kind)
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
          const before = latest("before");
          const after = latest("after");
          const same = Boolean(before && after && JSON.stringify(before.paramsJson) === JSON.stringify(after.paramsJson));
          const shared = row.captureJob.posts.some((post) => post.status === "handed_off" || post.status === "downloaded");
          return (
            <article key={row.id} className="card">
              <strong>{row.event}</strong>
              <p>
                {row.captureJob.stylist.displayName} · {displayFirstName(name)} ·{" "}
                {DateTime.fromJSDate(row.signedAt).setZone(SALON_TZ).toFormat("ccc LLL d, h:mm a")}
              </p>
              <p className="muted">
                {row.releaseVersion}
                {scope.likeness ? ` · ${scope.likeness === "back_of_head" ? "back of head" : "face"}` : ""}
                {same ? ` · same lighting fix (${before?.pipelineVersion})` : ""}
              </p>
              {row.event === "granted" ? (
                <p>
                  <a href={`/api/capture/${appointment.id}/image/signature`}>View signature</a>
                </p>
              ) : null}
              {row.event === "granted" ? <WithdrawButton appointmentId={appointment.id} /> : null}
              {row.event === "withdrawn" && shared ? <p>Remove the Instagram post by hand.</p> : null}
            </article>
          );
        })}
        {rows.length === 0 ? <p>No consent records yet.</p> : null}
      </div>
    </main>
  );
}
