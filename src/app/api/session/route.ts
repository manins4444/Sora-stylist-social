import { authed, isSession } from "@/lib/api";
import { readOnboarding } from "@/lib/onboarding/profile";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const profile = await readOnboarding(session);
  return Response.json({
    session: {
      name: profile.name,
      staffCode: session.staffCode,
      role: session.role,
      needsOnboarding: !profile.onboarded,
    },
  });
}
