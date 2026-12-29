import { authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { readOnboarding, saveOnboarding } from "@/lib/onboarding/profile";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  return Response.json(await readOnboarding(session));
}

export async function POST(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const body = (await request.json()) as {
    name?: string;
    email?: string;
    phone?: string;
    dailyCaptureGoal?: number;
    dailyPostGoal?: number;
    bookingUrl?: string;
    finish?: boolean;
  };
  try {
    return Response.json(await saveOnboarding(session, body));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save that.", 400);
  }
}
