import { describe, expect, it } from "vitest";
import { stylistBookingUrl } from "@/lib/booking/stylist-link";
import { captionWithContact } from "@/lib/captions/cta";
import { SALON } from "@/lib/salon";

describe("stylist booking link", () => {
  it("uses the stylist page and falls back to the salon booking page", () => {
    expect(stylistBookingUrl("https://book.example/flo", SALON.bookingUrl)).toBe("https://book.example/flo");
    expect(stylistBookingUrl("", SALON.bookingUrl)).toBe(SALON.bookingUrl);
    expect(stylistBookingUrl("  ", "")).toBe(SALON.bookingUrl);
  });

  it("puts the salon name, phone, and Book Now link in the caption", () => {
    const text = captionWithContact("Soft cut.", {
      salonName: SALON.name,
      phone: SALON.phone,
      bookingUrl: SALON.bookingUrl,
      cta: "Contact me to learn more.",
    });
    expect(text).toContain(SALON.name);
    expect(text).toContain("(561) 338-7597");
    expect(text).toContain(`Book Now: ${SALON.bookingUrl}`);
    expect(text).toContain("Contact me to learn more.");
  });
});
