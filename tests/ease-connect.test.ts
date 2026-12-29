import { describe, expect, it } from "vitest";
import { mapMeevoAppointment } from "@/lib/booking/meevo";
import { holdTip, livePhotoTip, rotatingTip, subjectFill } from "@/lib/media/live-tips";
import { recommendCapture } from "@/lib/reports/recommend";
import { pickCurrentVisit } from "@/lib/today/current-visit";
import { publishFacebook } from "@/lib/social/publish";

function frame(fill: number, width = 16, height = 20) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill;
    data[i + 1] = fill;
    data[i + 2] = fill;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

describe("easier capture and connections", () => {
  it("asks for more light on a dark frame", () => {
    expect(livePhotoTip({ frame: frame(20), matchingBefore: false })).toBe("Face the window");
  });

  it("uses subject fill for distance and holds a tip so it does not flicker", () => {
    const small = frame(180, 20, 24);
    for (let y = 10; y < 14; y += 1) {
      for (let x = 8; x < 12; x += 1) {
        const i = (y * 20 + x) * 4;
        small.data[i] = 40;
        small.data[i + 1] = 40;
        small.data[i + 2] = 40;
      }
    }
    expect(subjectFill(small)).toBeLessThan(0.22);
    expect(livePhotoTip({ frame: small, matchingBefore: false })).toBe("Move closer");
    const held = holdTip("Move closer", "Step back", 1000, 2000);
    expect(held.tip).toBe("Move closer");
    expect(rotatingTip(0, false)).not.toBe("Step back");
    expect(rotatingTip(1, true)).toBe("Line up with the before shot");
  });

  it("asks to line up when the after preview does not match the before shot", () => {
    const before = frame(90, 16, 20);
    const after = frame(90, 16, 20);
    for (let y = 2; y < 10; y += 1) {
      for (let x = 2; x < 8; x += 1) {
        const i = (y * 16 + x) * 4;
        before.data[i] = 20;
        before.data[i + 1] = 20;
        before.data[i + 2] = 20;
      }
    }
    for (let y = 10; y < 18; y += 1) {
      for (let x = 8; x < 14; x += 1) {
        const i = (y * 16 + x) * 4;
        after.data[i] = 20;
        after.data[i + 1] = 20;
        after.data[i + 2] = 20;
      }
    }
    expect(livePhotoTip({ frame: after, ghost: before, matchingBefore: true })).toBe("Line up with the before shot");
  });

  it("prefills the visit that is in the chair now", () => {
    const now = new Date("2026-12-29T18:00:00Z");
    const picked = pickCurrentVisit(
      [
        {
          id: "later",
          startAt: new Date("2026-12-29T21:00:00Z"),
          status: "booked",
          clientFirstName: "Mia",
          serviceName: "Haircut",
          walkIn: false,
          hasBefore: false,
        },
        {
          id: "now",
          startAt: new Date("2026-12-29T17:40:00Z"),
          status: "booked",
          clientFirstName: "Noah",
          serviceName: "Gloss",
          walkIn: false,
          hasBefore: false,
        },
      ],
      now,
    );
    expect(picked?.id).toBe("now");
    expect(picked?.clientFirstName).toBe("Noah");
  });

  it("recommends only a consented unshared capture", () => {
    const pick = recommendCapture([
      {
        appointmentId: "no-consent",
        consentGranted: false,
        shared: false,
        serviceName: "Full Balayage",
        ticketCents: 28000,
        metrics: { brightness: 0.5, contrast: 0.6, sharpness: 0.1 },
        serviceScore: 10,
      },
      {
        appointmentId: "ready",
        consentGranted: true,
        shared: false,
        serviceName: "Gloss",
        ticketCents: 9500,
        metrics: { brightness: 0.5, contrast: 0.5, sharpness: 0.08 },
        serviceScore: 2,
      },
    ]);
    expect(pick?.appointmentId).toBe("ready");
  });

  it("maps a Meevo appointment without storing a password", () => {
    const mapped = mapMeevoAppointment(
      {
        appointmentId: "appt-1",
        clientFirstName: "Noah Lee",
        employeeName: "Alicia Vega",
        startDateTime: "2026-12-29T15:00:00.000Z",
        serviceName: "Gloss",
        status: "Booked",
      },
      0,
    );
    expect(mapped?.clientFirstName).toBe("Noah");
    expect(mapped?.provider).toBe("meevo");
  });

  it("posts a Facebook Page photo through the official Graph API", async () => {
    process.env.FACEBOOK_APP_ID = "fb";
    process.env.FACEBOOK_APP_SECRET = "secret";
    const calls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL) => {
      calls.push(String(url));
      return Response.json({ id: "photo-1", post_id: "page-post-1" });
    }) as typeof fetch;
    const result = await publishFacebook({
      accessToken: "page-token",
      pageId: "page-1",
      caption: "A caption",
      mediaUrl: "https://example.com/photo.jpg",
      video: false,
    });
    globalThis.fetch = original;
    delete process.env.FACEBOOK_APP_ID;
    delete process.env.FACEBOOK_APP_SECRET;
    expect(result).toEqual({ mode: "posted", platform: "facebook", platformPostId: "page-post-1" });
    expect(calls[0]).toContain("/page-1/photos");
  });
});
