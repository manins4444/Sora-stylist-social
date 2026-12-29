import { authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { instagramConfigured, instagramRedirectUri } from "@/lib/social/config";
import { signOAuthState } from "@/lib/social/oauth-state";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  if (!instagramConfigured()) return jsonError("Instagram connect is not set up yet.", 503);
  const state = await signOAuthState({ stylistId: session.stylistId, tenantId: session.tenantId, platform: "instagram" });
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", process.env.INSTAGRAM_APP_ID!);
  url.searchParams.set("redirect_uri", instagramRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "instagram_business_basic,instagram_business_content_publish");
  url.searchParams.set("state", state);
  return Response.json({ url: url.toString() });
}
