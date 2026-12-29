import { decryptString, encryptString } from "@/lib/crypto";
import { withTenant } from "@/lib/with-tenant";
import type { SessionPayload } from "@/lib/session-token";

export type OnboardingProfile = {
  name: string;
  email: string;
  phone: string;
  dailyCaptureGoal: number;
  dailyPostGoal: number;
  bookingUrl: string;
  salonBookingUrl: string;
  onboarded: boolean;
  role: SessionPayload["role"];
};

export function clampGoal(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) return fallback;
  return parsed;
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export async function readOnboarding(session: SessionPayload): Promise<OnboardingProfile> {
  const stylist = await withTenant(session.tenantId, (tx) =>
    tx.stylist.findFirst({ where: { id: session.stylistId, tenantId: session.tenantId } }),
  );
  const tenant = await withTenant(session.tenantId, (tx) => tx.tenant.findFirst({ where: { id: session.tenantId }, select: { bookingUrl: true } }));
  return {
    bookingUrl: stylist?.bookingUrl ?? "",
    salonBookingUrl: tenant?.bookingUrl ?? "",
    name: stylist?.displayName ?? session.name,
    email: stylist?.notifyEmailEnc ? decryptString(stylist.notifyEmailEnc) ?? "" : "",
    phone: stylist?.notifyPhoneEnc ? decryptString(stylist.notifyPhoneEnc) ?? "" : "",
    dailyCaptureGoal: stylist?.dailyCaptureGoal ?? 2,
    dailyPostGoal: stylist?.dailyPostGoal ?? 1,
    onboarded: Boolean(stylist?.onboardedAt) || session.role === "manager",
    role: session.role,
  };
}

export async function saveOnboarding(
  session: SessionPayload,
  input: { name?: string; email?: string; phone?: string; bookingUrl?: string; dailyCaptureGoal?: number; dailyPostGoal?: number; finish?: boolean },
): Promise<OnboardingProfile> {
  const name = input.name?.trim();
  const email = input.email?.trim();
  const phone = input.phone?.trim();
  if (email && !validEmail(email)) throw new Error("Enter an email address.");
  if (phone && !validPhone(phone)) throw new Error("Enter a phone number.");
  const bookingUrl = input.bookingUrl?.trim() ?? "";
  if (input.bookingUrl !== undefined && bookingUrl && !/^https?:\/\//.test(bookingUrl)) throw new Error("Enter a booking link that starts with https.");
  await withTenant(session.tenantId, (tx) =>
    tx.stylist.update({
      where: { id: session.stylistId },
      data: {
        ...(name ? { displayName: name.slice(0, 80) } : {}),
        ...(email !== undefined ? { notifyEmailEnc: email ? encryptString(email) : "" } : {}),
        ...(phone !== undefined ? { notifyPhoneEnc: phone ? encryptString(phone) : "" } : {}),
        ...(input.dailyCaptureGoal !== undefined ? { dailyCaptureGoal: clampGoal(input.dailyCaptureGoal, 2) } : {}),
        ...(input.dailyPostGoal !== undefined ? { dailyPostGoal: clampGoal(input.dailyPostGoal, 1) } : {}),
        ...(input.finish ? { onboardedAt: new Date() } : {}),
        ...(input.bookingUrl !== undefined ? { bookingUrl } : {}),
        ...(email || phone ? { notifyChannel: email ? "email" : "sms" } : {}),
      },
    }),
  );
  return readOnboarding(session);
}
