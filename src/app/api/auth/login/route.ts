import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { SALON } from "@/lib/salon";
import { evaluateLockout, failuresInWindow, LOGIN_WINDOW_MS } from "@/lib/auth/rate-limit";
import { isValidPin, normalizeStaffCode } from "@/lib/auth/pin";
import { assertSameOrigin, clientIp, jsonError, loginIssuesToken } from "@/lib/http";
import { prisma } from "@/lib/db";
import { cookieSecure, SESSION_COOKIE, signSession } from "@/lib/session-token";
import { withTenant } from "@/lib/with-tenant";

const IP_MAX = 30;
let dummyHash: string | null = null;

async function dummyPinHash(): Promise<string> {
  dummyHash ??= await bcrypt.hash("not-a-real-pin", 10);
  return dummyHash;
}

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
  } catch {
    return jsonError("That request was blocked.", 403);
  }
  let body: { staffCode?: string; pin?: string; issueToken?: unknown; next?: unknown };
  try {
    body = (await request.json()) as { staffCode?: string; pin?: string; issueToken?: unknown };
  } catch {
    return jsonError("Enter your staff code and PIN.", 400);
  }
  const staffCode = normalizeStaffCode(body.staffCode ?? "");
  const pin = (body.pin ?? "").trim();
  if (!staffCode || !isValidPin(pin)) return jsonError("Enter your staff code and a 4 to 6 digit PIN.", 400);

  const tenant = await prisma.tenant.findUnique({ where: { slug: SALON.slug } });
  if (!tenant) return jsonError("The salon is not set up yet.", 500);
  const ip = clientIp(request);
  const since = new Date(Date.now() - LOGIN_WINDOW_MS);

  const decision = await withTenant(tenant.id, async (tx) => {
    await tx.loginAttempt.deleteMany({ where: { tenantId: tenant.id, createdAt: { lt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) } } });
    const recent = await tx.loginAttempt.findMany({
      where: { tenantId: tenant.id, createdAt: { gte: since }, OR: [{ staffCode }, { ip }] },
      select: { staffCode: true, ip: true, success: true, createdAt: true },
    });
    const codeFails = failuresInWindow(
      recent.filter((row) => row.staffCode === staffCode).map((row) => ({ at: row.createdAt, success: row.success })),
      new Date(),
    );
    const ipFails = failuresInWindow(
      recent.filter((row) => row.ip === ip).map((row) => ({ at: row.createdAt, success: row.success })),
      new Date(),
    );
    return {
      locked: evaluateLockout(codeFails).locked || evaluateLockout(ipFails, IP_MAX).locked,
    };
  });
  if (decision.locked) return jsonError("Too many tries. Wait 15 minutes and try again.", 429);

  const stylist = await withTenant(tenant.id, (tx) =>
    tx.stylist.findUnique({ where: { tenantId_staffCode: { tenantId: tenant.id, staffCode } } }),
  );
  const pinOk = stylist
    ? await bcrypt.compare(pin, stylist.pinHash)
    : await bcrypt.compare(pin, await dummyPinHash()).then(() => false);
  const ok = Boolean(stylist && stylist.active && pinOk);

  await withTenant(tenant.id, (tx) =>
    tx.loginAttempt.create({
      data: { tenantId: tenant.id, staffCode, ip, success: ok },
    }),
  );

  if (!stylist || !pinOk) return jsonError("That code or PIN is not right.", 401);
  if (!stylist.active) return jsonError("Ask a manager to turn this sign-in back on.", 403);

  const token = await signSession({
    stylistId: stylist.id,
    tenantId: tenant.id,
    role: stylist.role === "manager" ? "manager" : "stylist",
    name: stylist.displayName,
    staffCode: stylist.staffCode,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  const requested = typeof body.next === "string" && body.next.startsWith("/") && !body.next.startsWith("//") ? body.next : null;
  const needsOnboarding = stylist.role !== "manager" && !stylist.onboardedAt;
  const redirect = requested ?? (stylist.role === "manager" ? "/admin" : needsOnboarding ? "/onboarding" : "/today");
  if (!loginIssuesToken(body)) {
    return Response.json({ redirect });
  }
  return Response.json({
    redirect,
    token,
    session: {
      name: stylist.displayName,
      staffCode: stylist.staffCode,
      role: stylist.role === "manager" ? "manager" : "stylist",
      needsOnboarding,
    },
  });
}
