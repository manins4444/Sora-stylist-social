import { jwtVerify, SignJWT } from "jose";
import type { SocialPlatform } from "@/lib/social/accounts";

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET || "dev-only-session-secret";
  return new TextEncoder().encode(value);
}

export async function signOAuthState(input: { stylistId: string; tenantId: string; platform: SocialPlatform }): Promise<string> {
  return new SignJWT(input).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("20m").sign(secret());
}

export async function readOAuthState(token: string): Promise<{ stylistId: string; tenantId: string; platform: SocialPlatform } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.platform !== "instagram" && payload.platform !== "tiktok" && payload.platform !== "facebook") return null;
    if (typeof payload.stylistId !== "string" || typeof payload.tenantId !== "string") return null;
    return { stylistId: payload.stylistId, tenantId: payload.tenantId, platform: payload.platform };
  } catch {
    return null;
  }
}

export async function signPublicMedia(input: { tenantId: string; appointmentId: string; kind: string }): Promise<string> {
  return new SignJWT(input).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30m").sign(secret());
}

export async function signShareLink(input: { tenantId: string; appointmentId: string }): Promise<string> {
  return new SignJWT({ ...input, purpose: "compare" }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret());
}

export async function readShareLink(token: string): Promise<{ tenantId: string; appointmentId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.purpose !== "compare") return null;
    if (typeof payload.tenantId !== "string" || typeof payload.appointmentId !== "string") return null;
    return { tenantId: payload.tenantId, appointmentId: payload.appointmentId };
  } catch {
    return null;
  }
}

export async function readPublicMedia(token: string): Promise<{ tenantId: string; appointmentId: string; kind: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.tenantId !== "string" || typeof payload.appointmentId !== "string" || typeof payload.kind !== "string") return null;
    return { tenantId: payload.tenantId, appointmentId: payload.appointmentId, kind: payload.kind };
  } catch {
    return null;
  }
}
