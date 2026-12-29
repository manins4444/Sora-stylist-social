import { NextResponse } from "next/server";
import { saveSocialAccount } from "@/lib/social/accounts";
import { appUrl, tiktokRedirectUri } from "@/lib/social/config";
import { readOAuthState } from "@/lib/social/oauth-state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const parsed = state ? await readOAuthState(state) : null;
  if (!code || !parsed || parsed.platform !== "tiktok") {
    return NextResponse.redirect(`${appUrl()}/login`);
  }
  const body = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY ?? "",
    client_secret: process.env.TIKTOK_CLIENT_SECRET ?? "",
    code,
    grant_type: "authorization_code",
    redirect_uri: tiktokRedirectUri(),
  });
  const tokenRes = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string; refresh_token?: string; open_id?: string; expires_in?: number };
  if (!tokenRes.ok || !tokenJson.access_token) {
    return NextResponse.redirect(`${appUrl()}/today`);
  }
  await saveSocialAccount(
    { stylistId: parsed.stylistId, tenantId: parsed.tenantId, role: "stylist", name: "", staffCode: "" },
    {
      platform: "tiktok",
      platformUserId: tokenJson.open_id ?? "",
      username: "",
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: tokenJson.expires_in ? new Date(Date.now() + tokenJson.expires_in * 1000) : null,
    },
  );
  return new NextResponse("TikTok is connected. You can close this page and go back to Salon Sora.", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
