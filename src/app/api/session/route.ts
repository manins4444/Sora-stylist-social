import { authed, isSession } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  return Response.json({
    session: {
      name: session.name,
      staffCode: session.staffCode,
      role: session.role,
    },
  });
}
