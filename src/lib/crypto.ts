import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "crypto";

function encryptionKey(): Buffer {
  const secret = process.env.PII_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("PII_ENCRYPTION_KEY is required.");
    }
    return createHash("sha256").update("dev-only-pii-key").digest();
  }
  return createHash("sha256").update(secret).digest();
}

export function encryptString(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptString(payload: string): string | null {
  if (!payload) return null;
  try {
    const buf = Buffer.from(payload, "base64");
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function clientRefHmac(tenantSecret: string, provider: string, clientId: string): string {
  return createHmac("sha256", tenantSecret).update(`${provider}:${clientId}`).digest("hex");
}

export function tenantHmacSecret(): string {
  return process.env.PII_ENCRYPTION_KEY || process.env.SESSION_SECRET || "dev-only-pii-key";
}
