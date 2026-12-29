import { saveSocialAccount, type SocialPlatform } from "@/lib/social/accounts";
import type { SessionPayload } from "@/lib/session-token";

export type LiveAccount = {
  platform: SocialPlatform;
  platformUserId: string;
  username: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
};

export async function refreshInstagramToken(accessToken: string): Promise<{ accessToken: string; expiresAt: Date } | null> {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url);
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!response.ok || !data.access_token) return null;
  return { accessToken: data.access_token, expiresAt: new Date(Date.now() + (data.expires_in ?? 60 * 24 * 3600) * 1000) };
}

export async function exchangeInstagramLongLived(shortToken: string): Promise<{ accessToken: string; expiresAt: Date } | null> {
  const secret = process.env.INSTAGRAM_APP_SECRET;
  if (!secret) return null;
  const url = new URL("https://graph.instagram.com/access_token");
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("access_token", shortToken);
  const response = await fetch(url);
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!response.ok || !data.access_token) return null;
  return { accessToken: data.access_token, expiresAt: new Date(Date.now() + (data.expires_in ?? 60 * 24 * 3600) * 1000) };
}

export async function refreshTikTokToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date } | null> {
  const body = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY ?? "",
    client_secret: process.env.TIKTOK_CLIENT_SECRET ?? "",
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!response.ok || !data.access_token || !data.refresh_token) return null;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + (data.expires_in ?? 7200) * 1000),
  };
}

export async function ensureFreshAccount(session: SessionPayload, account: LiveAccount): Promise<LiveAccount> {
  const expiresSoon = account.expiresAt ? account.expiresAt.getTime() - Date.now() < 5 * 60 * 1000 : false;
  if (!expiresSoon) return account;
  if (account.platform === "instagram") {
    const refreshed = await refreshInstagramToken(account.accessToken);
    if (!refreshed) return account;
    await saveSocialAccount(session, {
      platform: "instagram",
      platformUserId: account.platformUserId,
      username: account.username,
      accessToken: refreshed.accessToken,
      expiresAt: refreshed.expiresAt,
    });
    return { ...account, accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
  }
  if (!account.refreshToken) return account;
  const refreshed = await refreshTikTokToken(account.refreshToken);
  if (!refreshed) return account;
  await saveSocialAccount(session, {
    platform: "tiktok",
    platformUserId: account.platformUserId,
    username: account.username,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken,
    expiresAt: refreshed.expiresAt,
  });
  return { ...account, accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken, expiresAt: refreshed.expiresAt };
}
