import type { CaptureStep, CaptureView, Likeness } from "@/api/types";

export const HOLD_TO_RECORD_MS = 250;
export const VIDEO_CAPTURE_MAX_MS = 12_000;

export function stepLabel(step: CaptureStep): string {
  switch (step) {
    case "before":
      return "1 of 4 · Before";
    case "consent":
      return "2 of 4 · Consent";
    case "after":
      return "3 of 4 · After";
    case "caption":
      return "4 of 4 · Caption";
    case "share":
      return "Share";
    case "shared":
      return "Done";
    case "declined":
      return "Declined";
    case "withdrawn":
      return "Withdrawn";
    default: {
      const neverStep: never = step;
      return neverStep;
    }
  }
}

export function captionPreview(text: string | null | undefined): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "Caption ready.";
  return clean.length > 90 ? `${clean.slice(0, 87).trim()}…` : clean;
}

export function captionStyleName(style: string): string {
  switch (style) {
    case "warm":
      return "Warm";
    case "short":
      return "Short";
    case "expert":
      return "From the chair";
    default:
      return style;
  }
}

export function appointmentActionLabel(card: { status: string; shared: boolean; hasBefore: boolean }): string {
  if (card.status === "cancelled") return "Cancelled";
  if (card.shared) return "Shared";
  if (card.hasBefore) return "Add the after";
  return "Before photo";
}

export function shutterRelease(input: { heldMs: number; recording: boolean; cancelled: boolean }): "photo" | "stop" | "none" {
  if (input.cancelled) return input.recording ? "stop" : "none";
  if (input.recording) return "stop";
  if (input.heldMs >= HOLD_TO_RECORD_MS) return "none";
  return "photo";
}

export function ghostKind(view: CaptureView): "before_poster" | "before" | null {
  if (view.beforeMediaType === "video" && view.beforePosterVersion) return "before_poster";
  if (view.beforeVersion) return "before";
  return null;
}

export function ghostVersion(view: CaptureView): string | null {
  const kind = ghostKind(view);
  if (kind === "before_poster") return view.beforePosterVersion;
  if (kind === "before") return view.beforeVersion;
  return null;
}

export type SharePlan = {
  primaryKind: "reel" | "composite";
  primaryName: string;
  primaryMime: string;
  extra: { kind: "before" | "after"; name: string; mime: string }[];
};

export function sharePlan(view: CaptureView): SharePlan {
  if (view.reelVersion) {
    return {
      primaryKind: "reel",
      primaryName: "transformation-reel.mp4",
      primaryMime: "video/mp4",
      extra: [],
    };
  }
  const mixed = view.beforeMediaType === "video" || view.afterMediaType === "video";
  return {
    primaryKind: "composite",
    primaryName: "before-after.jpg",
    primaryMime: "image/jpeg",
    extra: mixed
      ? []
      : [
          { kind: "before", name: "before.jpg", mime: "image/jpeg" },
          { kind: "after", name: "after.jpg", mime: "image/jpeg" },
        ],
  };
}

export function downloadName(kind: "before" | "after" | "composite" | "reel", mediaType: "image" | "video" | null): string {
  if (kind === "reel") return "transformation-reel.mp4";
  if (kind === "composite") return "before-after.jpg";
  return mediaType === "video" ? `${kind}.mp4` : `${kind}.jpg`;
}

export function canSaveConsent(input: { agreed: boolean; signature: string | null; likeness: Likeness | null }): boolean {
  return Boolean(input.agreed && input.signature && input.likeness);
}

export function releaseText(salonName: string): string {
  return [
    `${salonName} would like to post before-and-after photos or videos of this visit on the stylist's own Instagram and TikTok accounts.`,
    "The photos and videos show the stylist's work. This app does not post them to a salon account.",
    "The client can decline. If they decline, the photos and videos are deleted and nothing is shared.",
    "The client can later ask the salon to stop using the photos and videos. Posts already on other phones cannot be recalled.",
    "The client's name is not written into the caption.",
  ].join(" ");
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function normalizeStaffCode(code: string): string {
  return code.trim().toLowerCase();
}

export function mediaUrl(baseUrl: string, appointmentId: string, kind: string, version: string | null): string {
  const root = baseUrl.replace(/\/$/, "");
  return `${root}/api/capture/${appointmentId}/image/${kind}?v=${version ?? "1"}`;
}
