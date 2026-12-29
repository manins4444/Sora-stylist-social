import { describe, expect, it } from "vitest";
import {
  appointmentActionLabel,
  canSaveConsent,
  captionPreview,
  captionStyleName,
  downloadName,
  ghostKind,
  isValidPin,
  mediaUrl,
  normalizeStaffCode,
  sharePlan,
  shutterRelease,
  stepLabel,
} from "../src/lib/flow";
import { clampOffset, outputLabel, previewAspect, suggestedTikTokUsername } from "../src/lib/look";
import { rotatingTip } from "../src/lib/live-tips";
import { downloadHeaders, shareSheetOptions } from "../src/lib/share";
import type { CaptureView } from "../src/api/types";

const baseView: CaptureView = {
  appointmentId: "appt-1",
  clientFirstName: "Client",
  serviceName: "Walk-in",
  timeLabel: "Walk-in · 10:00 AM",
  step: "share",
  consent: "granted",
  manualTakedown: false,
  honestEdit: true,
  beforeVersion: "before-sha",
  afterVersion: "after-sha",
  compositeVersion: "comp-sha",
  beforeMediaType: "image",
  afterMediaType: "image",
  beforePosterVersion: null,
  afterPosterVersion: null,
  reelVersion: null,
  variants: [],
  chosenText: "A caption",
  shareStatus: null,
};

describe("iOS capture flow helpers", () => {
  it("labels each capture step", () => {
    expect(stepLabel("before")).toBe("1 of 3 · Before");
    expect(stepLabel("consent")).toBe("2 of 3 · Consent");
    expect(stepLabel("caption")).toBe("Caption");
    expect(captionStyleName("expert")).toBe("From the chair");
    expect(captionPreview("A short caption")).toBe("A short caption");
    expect(captionPreview("x".repeat(160)).endsWith("…")).toBe(true);
  });

  it("uses a still from the before video as the after overlay", () => {
    expect(ghostKind({ ...baseView, beforeMediaType: "video", beforePosterVersion: "poster" })).toBe("before_poster");
    expect(ghostKind(baseView)).toBe("before");
  });

  it("shares the reel when both shots are videos, otherwise the side-by-side set", () => {
    expect(sharePlan({ ...baseView, reelVersion: "reel-sha" }).primaryKind).toBe("reel");
    expect(sharePlan(baseView).extra).toHaveLength(2);
    expect(sharePlan({ ...baseView, beforeMediaType: "video" }).extra).toHaveLength(0);
  });

  it("treats a short press as a photo and a hold as record", () => {
    expect(shutterRelease({ heldMs: 80, recording: false, cancelled: false })).toBe("photo");
    expect(shutterRelease({ heldMs: 400, recording: true, cancelled: false })).toBe("stop");
    expect(shutterRelease({ heldMs: 40, recording: false, cancelled: true })).toBe("none");
  });

  it("requires the consent checkbox and a signature", () => {
    expect(canSaveConsent({ agreed: true, signature: "data:image/png;base64,abc", likeness: "face" })).toBe(true);
    expect(canSaveConsent({ agreed: false, signature: "data:image/png;base64,abc", likeness: "face" })).toBe(true);
    expect(canSaveConsent({ agreed: true, signature: null, likeness: "face" })).toBe(false);
  });

  it("normalizes staff sign-in and media URLs", () => {
    expect(normalizeStaffCode(" Alicia ")).toBe("alicia");
    expect(isValidPin("2580")).toBe(true);
    expect(isValidPin("12")).toBe(false);
    expect(mediaUrl("https://sora.example/", "appt-1", "before", "abc")).toBe(
      "https://sora.example/api/capture/appt-1/image/before?v=abc",
    );
    expect(downloadName("after", "video")).toBe("after.mp4");
    expect(appointmentActionLabel({ status: "booked", shared: false, hasBefore: true })).toBe("Add the after");
  });

  it("downloads protected media with a bearer token and shares files that already have an extension", () => {
    expect(downloadHeaders({ Authorization: "Bearer abc" })).toEqual({ Authorization: "Bearer abc" });
    expect(shareSheetOptions("before-after.jpg", "image/jpeg")).toEqual({ dialogTitle: "Share to Instagram" });
    expect(shareSheetOptions("transformation-reel.mp4", "video/mp4")).toEqual({ dialogTitle: "Share to Instagram" });
    expect(shareSheetOptions("before-after.jpg", "image/jpeg", "Share to TikTok")).toEqual({ dialogTitle: "Share to TikTok" });
  });

  it("uses plain words for the finished result and a TikTok username", () => {
    expect(outputLabel("picture", false)).toBe("Picture");
    expect(outputLabel("video", true)).toBe("Short video");
    expect(suggestedTikTokUsername("Alicia Vega")).toBe("aliciavegahair");
    expect(previewAspect("portrait")).toBe(4 / 5);
    expect(previewAspect("story")).toBe(9 / 16);
    expect(clampOffset(80)).toBe(40);
  });

  it("rotates only general camera tips that do not contradict each other", () => {
    expect(rotatingTip(0, false)).toBe("Face the window");
    expect(rotatingTip(1, false)).toBe("Keep the hair in the frame");
    expect(rotatingTip(1, true)).toBe("Line up with the before shot");
  });
});
