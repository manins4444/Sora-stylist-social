import { authed, isSession } from "@/lib/api";
import { stylistDashboard } from "@/lib/reports/dashboard";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const dashboard = await stylistDashboard(session);
  return Response.json(dashboard);
}
