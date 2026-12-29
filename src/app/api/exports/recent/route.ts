import { authed, isSession } from "@/lib/api";
import { zipStore } from "@/lib/media/zip";
import { withTenant } from "@/lib/with-tenant";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const jobs = await withTenant(session.tenantId, (tx) =>
    tx.captureJob.findMany({
      where: { tenantId: session.tenantId, stylistId: session.stylistId },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: {
        id: true,
        media: { where: { kind: "composite", deletedAt: null }, select: { bytes: true, byteSize: true } },
        consents: { select: { event: true, signedAt: true } },
      },
    }),
  );
  const files = jobs
    .filter((job) => job.consents.some((item) => item.event === "granted") && job.media[0] && job.media[0].byteSize > 0)
    .map((job, index) => ({ name: `comparison-${index + 1}.jpg`, bytes: Buffer.from(job.media[0]!.bytes) }));
  if (files.length === 0) return Response.json({ error: "No recent comparisons are ready to save." }, { status: 404 });
  return new Response(new Uint8Array(zipStore(files)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": "attachment; filename=recent-comparisons.zip",
    },
  });
}
