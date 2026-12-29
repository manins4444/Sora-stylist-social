import { authed, isSession } from "@/lib/api";
import { jsonError } from "@/lib/http";
import { facebookConfigured, facebookRedirectUri } from "@/lib/social/config";
import { signOAuthState } from "@/lib/social/oauth-state";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  if (!facebookConfigured()) return jsonError("Facebook connect is not set up yet.", 503);
  const state = await signOAuthState({ stylistId: session.stylistId, tenantId: session.tenantId, platform: "facebook" });
  const url = new URL("https://www.facebook.com/v26.0/dialog/oauth");
  url.searchParams.set("client_id", process.env.FACEBOOK_APP_ID!);
  url.searchParams.set("redirect_uri", facebookRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "pages_show_list,pages_read_engagement,pages_manage_posts,publish_video");
  url.searchParams.set("state", state);
  return Response.json({ url: url.toString() });
}
