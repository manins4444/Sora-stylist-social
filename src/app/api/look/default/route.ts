import { authed, isSession } from "@/lib/api";
import { parseLook } from "@/lib/compare/look";
import { withTenant } from "@/lib/with-tenant";

export async function POST(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const look = parseLook(await request.json());
  await withTenant(session.tenantId, (tx) =>
    tx.stylist.update({ where: { id: session.stylistId }, data: { defaultLookJson: look } }),
  );
  return Response.json({ ok: true, look });
}
