import { jwtVerify, SignJWT } from "jose";

export type SessionRole = "stylist" | "manager";

export type SessionPayload = {
  stylistId: string;
  tenantId: string;
  role: SessionRole;
  name: string;
  staffCode: string;
};

export const SESSION_COOKIE = "sora_session";

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is required.");
    return new TextEncoder().encode("dev-only-session-secret");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function readSessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role !== "stylist" && payload.role !== "manager") return null;
    if (typeof payload.stylistId !== "string" || typeof payload.tenantId !== "string") return null;
    if (typeof payload.name !== "string" || typeof payload.staffCode !== "string") return null;
    return {
      stylistId: payload.stylistId,
      tenantId: payload.tenantId,
      role: payload.role,
      name: payload.name,
      staffCode: payload.staffCode,
    };
  } catch {
    return null;
  }
}

export function cookieSecure(): boolean {
  return (process.env.APP_URL ?? "").startsWith("https://");
}
