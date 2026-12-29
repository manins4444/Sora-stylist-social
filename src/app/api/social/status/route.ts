import { authed, isSession } from "@/lib/api";
import { MeevoApiConnector } from "@/lib/booking/connector";
import { meevoConfig, meevoRequirements } from "@/lib/booking/meevo";
import { listSocialAccounts } from "@/lib/social/accounts";
import { facebookConfigured, instagramConfigured, tiktokConfigured } from "@/lib/social/config";
import { suggestedTikTokUsername } from "@/lib/social/username";

export async function GET(request: Request) {
  const session = await authed(request);
  if (!isSession(session)) return session;
  const accounts = await listSocialAccounts(session);
  const meevoReady = Boolean(meevoConfig());
  const meevo = meevoReady ? await new MeevoApiConnector().connect() : { ok: false, message: meevoRequirements() };
  return Response.json({
    instagramReady: instagramConfigured(),
    tiktokReady: tiktokConfigured(),
    facebookReady: facebookConfigured(),
    instagram: accounts.find((item) => item.platform === "instagram") ?? null,
    tiktok: accounts.find((item) => item.platform === "tiktok") ?? null,
    facebook: accounts.find((item) => item.platform === "facebook") ?? null,
    meevo: { connected: meevo.ok, ready: meevoReady, message: meevo.message },
    suggestedTikTokUsername: suggestedTikTokUsername(session.name),
  });
}
