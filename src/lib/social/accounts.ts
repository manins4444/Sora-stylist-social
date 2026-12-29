import { decryptString, encryptString } from "@/lib/crypto";
import { withTenant } from "@/lib/with-tenant";
import type { SessionPayload } from "@/lib/session-token";

export type SocialPlatform = "instagram" | "tiktok" | "facebook";

export function isSocialPlatform(value: string): value is SocialPlatform {
  return value === "instagram" || value === "tiktok" || value === "facebook";
}

export async function saveSocialAccount(
  session: SessionPayload,
  input: {
    platform: SocialPlatform;
    platformUserId: string;
    username: string;
    accessToken: string;
    refreshToken?: string;
    expiresAt?: Date | null;
  },
): Promise<void> {
  await withTenant(session.tenantId, (tx) =>
    tx.socialAccount.upsert({
      where: { stylistId_platform: { stylistId: session.stylistId, platform: input.platform } },
      create: {
        tenantId: session.tenantId,
        stylistId: session.stylistId,
        platform: input.platform,
        platformUserId: input.platformUserId,
        username: input.username,
        accessTokenEnc: encryptString(input.accessToken),
        refreshTokenEnc: input.refreshToken ? encryptString(input.refreshToken) : "",
        expiresAt: input.expiresAt ?? null,
      },
      update: {
        platformUserId: input.platformUserId,
        username: input.username,
        accessTokenEnc: encryptString(input.accessToken),
        refreshTokenEnc: input.refreshToken ? encryptString(input.refreshToken) : "",
        expiresAt: input.expiresAt ?? null,
      },
    }),
  );
}

export async function readSocialAccount(session: SessionPayload, platform: SocialPlatform) {
  const row = await withTenant(session.tenantId, (tx) =>
    tx.socialAccount.findUnique({ where: { stylistId_platform: { stylistId: session.stylistId, platform } } }),
  );
  if (!row) return null;
  const accessToken = decryptString(row.accessTokenEnc);
  if (!accessToken) return null;
  return {
    platform,
    platformUserId: row.platformUserId,
    username: row.username,
    accessToken,
    refreshToken: row.refreshTokenEnc ? decryptString(row.refreshTokenEnc) : null,
    expiresAt: row.expiresAt,
  };
}

export async function listSocialAccounts(session: SessionPayload) {
  const rows = await withTenant(session.tenantId, (tx) =>
    tx.socialAccount.findMany({
      where: { stylistId: session.stylistId, tenantId: session.tenantId },
      select: { platform: true, username: true, connectedAt: true },
    }),
  );
  return rows;
}
