import { authed, isSession } from "@/lib/api";
import { listSocialAccounts } from "@/lib/social/accounts";
import { instagramConfigured, tiktokConfigured } from "@/lib/social/config";
import { suggestedTikTokUsername } from "@/lib/social/username";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const accounts = await listSocialAccounts(session);
  return Response.json({
    instagramReady: instagramConfigured(),
    tiktokReady: tiktokConfigured(),
    instagram: accounts.find((item) => item.platform === "instagram") ?? null,
    tiktok: accounts.find((item) => item.platform === "tiktok") ?? null,
    suggestedTikTokUsername: suggestedTikTokUsername(session.name),
  });
}
