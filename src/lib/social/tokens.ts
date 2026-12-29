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

export async function exchangeFacebookLongLived(shortToken: string): Promise<{ accessToken: string; expiresAt: Date } | null> {
  const id = process.env.FACEBOOK_APP_ID;
  const secret = process.env.FACEBOOK_APP_SECRET;
  if (!id || !secret) return null;
  const url = new URL("https://graph.facebook.com/v26.0/oauth/access_token");
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", id);
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("fb_exchange_token", shortToken);
  const response = await fetch(url);
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!response.ok || !data.access_token) return null;
  return { accessToken: data.access_token, expiresAt: new Date(Date.now() + (data.expires_in ?? 60 * 24 * 3600) * 1000) };
}

export async function refreshFacebookPageToken(
  userToken: string | null,
  pageId: string,
): Promise<{ accessToken: string; userToken: string; username: string; expiresAt: Date | null } | null> {
  if (!userToken) return null;
  const longLived = (await exchangeFacebookLongLived(userToken)) ?? { accessToken: userToken, expiresAt: null };
  const response = await fetch(
    `https://graph.facebook.com/v26.0/me/accounts?fields=id,name,access_token,tasks&access_token=${encodeURIComponent(longLived.accessToken)}`,
  );
  const data = (await response.json()) as { data?: Array<{ id?: string; name?: string; access_token?: string; tasks?: string[] }> };
  const page = (data.data ?? []).find((item) => item.id === pageId) ?? (data.data ?? []).find((item) => item.tasks?.includes("CREATE_CONTENT"));
  if (!response.ok || !page?.id || !page.access_token) return null;
  return { accessToken: page.access_token, userToken: longLived.accessToken, username: page.name ?? "", expiresAt: null };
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
  if (account.platform === "facebook") {
    const refreshed = await refreshFacebookPageToken(account.refreshToken, account.platformUserId);
    if (!refreshed) return account;
    await saveSocialAccount(session, {
      platform: "facebook",
      platformUserId: account.platformUserId,
      username: refreshed.username || account.username,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.userToken,
      expiresAt: refreshed.expiresAt,
    });
    return {
      ...account,
      username: refreshed.username || account.username,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.userToken,
      expiresAt: refreshed.expiresAt,
    };
  }
  if (account.platform !== "tiktok" || !account.refreshToken) return account;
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
