import { NextResponse } from "next/server";
import { saveSocialAccount } from "@/lib/social/accounts";
import { appUrl, facebookRedirectUri } from "@/lib/social/config";
import { readOAuthState } from "@/lib/social/oauth-state";
import { exchangeFacebookLongLived } from "@/lib/social/tokens";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const parsed = state ? await readOAuthState(state) : null;
  if (!code || !parsed || parsed.platform !== "facebook") {
    return NextResponse.redirect(`${appUrl()}/login`);
  }
  const tokenUrl = new URL("https://graph.facebook.com/v26.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", process.env.FACEBOOK_APP_ID ?? "");
  tokenUrl.searchParams.set("client_secret", process.env.FACEBOOK_APP_SECRET ?? "");
  tokenUrl.searchParams.set("redirect_uri", facebookRedirectUri());
  tokenUrl.searchParams.set("code", code);
  const tokenRes = await fetch(tokenUrl);
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenJson.access_token) {
    return NextResponse.redirect(`${appUrl()}/today`);
  }
  const longLived = await exchangeFacebookLongLived(tokenJson.access_token);
  const userToken = longLived?.accessToken ?? tokenJson.access_token;
  const pagesRes = await fetch(
    `https://graph.facebook.com/v26.0/me/accounts?fields=id,name,access_token,tasks&access_token=${encodeURIComponent(userToken)}`,
  );
  const pages = (await pagesRes.json()) as { data?: Array<{ id?: string; name?: string; access_token?: string; tasks?: string[] }> };
  const page = (pages.data ?? []).find((item) => item.tasks?.includes("CREATE_CONTENT") && item.id && item.access_token) ?? pages.data?.[0];
  if (!page?.id || !page.access_token) {
    return new NextResponse("Facebook signed in, but no Page you can post to was found. You can close this page.", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  await saveSocialAccount(
    { stylistId: parsed.stylistId, tenantId: parsed.tenantId, role: "stylist", name: "", staffCode: "" },
    {
      platform: "facebook",
      platformUserId: page.id,
      username: page.name ?? "",
      accessToken: page.access_token,
      refreshToken: userToken,
      expiresAt: new Date(Date.now() + 50 * 24 * 3600 * 1000),
    },
  );
  return new NextResponse("Facebook is connected. You can close this page and go back to Salon Sora.", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
