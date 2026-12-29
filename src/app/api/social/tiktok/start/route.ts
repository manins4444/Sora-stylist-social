import { authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { tiktokConfigured, tiktokRedirectUri } from "@/lib/social/config";
import { signOAuthState } from "@/lib/social/oauth-state";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  if (!tiktokConfigured()) return jsonError("TikTok connect is not set up yet.", 503);
  const state = await signOAuthState({ stylistId: session.stylistId, tenantId: session.tenantId, platform: "tiktok" });
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.searchParams.set("client_key", process.env.TIKTOK_CLIENT_KEY!);
  url.searchParams.set("redirect_uri", tiktokRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "user.info.basic,video.publish,video.list");
  url.searchParams.set("state", state);
  return Response.json({ url: url.toString() });
}
