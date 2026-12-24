import { WalkInCapture } from "@/components/WalkInCapture";
import { formatSalonTime, weekRange } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const range = weekRange();
  const data = await withTenant(session.tenantId, async (tx) => {
    const stylists = await tx.stylist.findMany({
      where: { tenantId: session.tenantId, role: "stylist" },
      orderBy: { displayName: "asc" },
    });
    const posts = await tx.post.findMany({
      where: {
        tenantId: session.tenantId,
        createdAt: { gte: range.start, lt: range.end },
        status: { in: ["handed_off", "downloaded"] },
      },
      include: { stylist: true },
      orderBy: { createdAt: "desc" },
    });
    const services = await tx.service.findMany({
      where: { tenantId: session.tenantId, isVisual: true },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    return { stylists, posts, services: services.map((item) => item.name) };
  });
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const post of data.posts) {
    const key = `${post.stylistId}:${post.captureJobId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    counts.set(post.stylistId, (counts.get(post.stylistId) ?? 0) + 1);
  }

  return (
    <main>
      <WalkInCapture services={data.services} />
      <p className="lede">Posts this week · {range.label}</p>
      <section className="stats">
        {data.stylists.map((stylist) => (
          <article key={stylist.id} className="card">
            <p className="stat">{counts.get(stylist.id) ?? 0}</p>
            <strong>{stylist.displayName}</strong>
            <p className="muted">posts</p>
          </article>
        ))}
      </section>
      <h2>Recent shares</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Stylist</th>
              <th>How</th>
              <th>Caption</th>
            </tr>
          </thead>
          <tbody>
            {data.posts.slice(0, 20).map((post) => (
              <tr key={post.id}>
                <td>{formatSalonTime(post.createdAt)}</td>
                <td>{post.stylist.displayName}</td>
                <td>{post.status === "handed_off" ? "Share sheet" : "Download"}</td>
                <td>{post.captionText.slice(0, 140)}</td>
              </tr>
            ))}
            {data.posts.length === 0 ? (
              <tr>
                <td colSpan={4}>No shares yet this week.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="muted">Shares go only to the stylist's own Instagram. This desk does not post for them.</p>
    </main>
  );
}
