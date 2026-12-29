import { StylistCreateForm, StylistRowActions } from "@/components/AdminForms";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function StylistsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const stylists = await withTenant(session.tenantId, (tx) =>
    tx.stylist.findMany({ where: { tenantId: session.tenantId }, orderBy: { displayName: "asc" } }),
  );
  return (
    <main>
      <h2>Stylists</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Code</th>
              <th>Instagram</th>
              <th>Role</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {stylists.map((stylist) => (
              <tr key={stylist.id}>
                <td>
                  {stylist.displayName}
                  {!stylist.active ? <div className="muted">Off</div> : null}
                </td>
                <td>{stylist.staffCode}</td>
                <td>{stylist.igHandle ? `@${stylist.igHandle}` : ""}</td>
                <td>{stylist.role}</td>
                <td>
                  <StylistRowActions id={stylist.id} active={stylist.active} bookingUrl={stylist.bookingUrl} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <StylistCreateForm />
    </main>
  );
}
