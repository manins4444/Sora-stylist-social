import { cookies } from "next/headers";
import { assertSameOrigin, jsonError } from "@/lib/http";
import { cookieSecure, SESSION_COOKIE } from "@/lib/session-token";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
  } catch {
    return jsonError("That request was blocked.", 403);
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: cookieSecure(), path: "/", maxAge: 0 });
  return Response.json({ ok: true });
}
