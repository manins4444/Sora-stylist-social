export const DEFAULT_API_URL = "https://sora-stylist-social.onrender.com";

export function apiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  return (fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_API_URL).replace(/\/$/, "");
}
