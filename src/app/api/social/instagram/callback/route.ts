import { NextResponse } from "next/server";
import { saveSocialAccount } from "@/lib/social/accounts";
import { appUrl, instagramRedirectUri } from "@/lib/social/config";
import { readOAuthState } from "@/lib/social/oauth-state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const parsed = state ? await readOAuthState(state) : null;
  if (!code || !parsed || parsed.platform !== "instagram") {
    return NextResponse.redirect(`${appUrl()}/login`);
  }
  const body = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID ?? "",
    client_secret: process.env.INSTAGRAM_APP_SECRET ?? "",
    grant_type: "authorization_code",
    redirect_uri: instagramRedirectUri(),
    code,
  });
  const tokenRes = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body });
  const tokenJson = (await tokenRes.json()) as { access_token?: string; user_id?: string | number };
  if (!tokenRes.ok || !tokenJson.access_token) {
    return NextResponse.redirect(`${appUrl()}/today`);
  }
  const meRes = await fetch(`https://graph.instagram.com/v21.0/me?fields=id,username&access_token=${encodeURIComponent(tokenJson.access_token)}`);
  const me = (await meRes.json()) as { id?: string; username?: string };
  await saveSocialAccount(
    {
      stylistId: parsed.stylistId,
      tenantId: parsed.tenantId,
      role: "stylist",
      name: "",
      staffCode: "",
    },
    {
      platform: "instagram",
      platformUserId: String(me.id ?? tokenJson.user_id ?? ""),
      username: me.username ?? "",
      accessToken: tokenJson.access_token,
    },
  );
  return new NextResponse("Instagram is connected. You can close this page and go back to Salon Sora.", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
