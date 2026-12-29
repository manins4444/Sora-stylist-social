import { SALON } from "@/lib/salon";

export function stylistBookingUrl(stylistUrl: string | null | undefined, salonUrl: string | null | undefined): string {
  const own = stylistUrl?.trim() ?? "";
  if (own) return own;
  const salon = salonUrl?.trim() ?? "";
  return salon || SALON.bookingUrl;
}

export function validBookingUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
