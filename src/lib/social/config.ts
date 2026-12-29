export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function instagramConfigured(): boolean {
  return Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET);
}

export function tiktokConfigured(): boolean {
  return Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);
}

export function facebookConfigured(): boolean {
  return Boolean(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);
}

export function instagramRedirectUri(): string {
  return `${appUrl()}/api/social/instagram/callback`;
}

export function tiktokRedirectUri(): string {
  return `${appUrl()}/api/social/tiktok/callback`;
}

export function facebookRedirectUri(): string {
  return `${appUrl()}/api/social/facebook/callback`;
}
