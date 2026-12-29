export const RELEASE_VERSION = "release-v1";

export function releaseText(salonName: string): string {
  return [
    `${salonName} would like to post before-and-after photos or videos of this visit on the stylist's own Instagram, Facebook, and TikTok accounts.`,
    "The photos and videos show the stylist's work. This app does not post them to a salon account.",
    "The client can decline. If they decline, the photos and videos are deleted and nothing is shared.",
    "The client can later ask the salon to stop using the photos and videos. Posts already on other phones cannot be recalled.",
    "The client's name is not written into the caption.",
  ].join(" ");
}

export type ConsentEventName = "granted" | "declined" | "withdrawn";
export type ConsentState = "none" | ConsentEventName;
export type Likeness = "face" | "back_of_head";

export function isConsentEvent(value: string): value is ConsentEventName {
  switch (value) {
    case "granted":
    case "declined":
    case "withdrawn":
      return true;
    default:
      return false;
  }
}

export function resolveConsent(events: { event: string; at: Date }[]): ConsentState {
  if (events.length === 0) return "none";
  const latest = [...events].sort((a, b) => a.at.getTime() - b.at.getTime()).at(-1);
  if (!latest || !isConsentEvent(latest.event)) return "none";
  switch (latest.event) {
    case "granted":
    case "declined":
    case "withdrawn":
      return latest.event;
    default: {
      const neverEvent: never = latest.event;
      return neverEvent;
    }
  }
}

export type PrivacyEffect = {
  shareAllowed: boolean;
  deleteStoredPhotos: boolean;
  manualTakedown: boolean;
};

export function privacyEffect(state: ConsentState, shared: boolean): PrivacyEffect {
  switch (state) {
    case "none":
      return { shareAllowed: false, deleteStoredPhotos: false, manualTakedown: false };
    case "granted":
      return { shareAllowed: true, deleteStoredPhotos: false, manualTakedown: false };
    case "declined":
      return { shareAllowed: false, deleteStoredPhotos: true, manualTakedown: false };
    case "withdrawn":
      return { shareAllowed: false, deleteStoredPhotos: true, manualTakedown: shared };
    default: {
      const neverState: never = state;
      throw new Error(neverState);
    }
  }
}

export function assertShareAllowed(state: ConsentState): { ok: true } | { ok: false; reason: string } {
  const effect = privacyEffect(state, false);
  if (effect.shareAllowed) return { ok: true };
  switch (state) {
    case "none":
      return { ok: false, reason: "A signed client consent is required before anything can be shared." };
    case "declined":
      return { ok: false, reason: "The client declined. These photos cannot be shared." };
    case "withdrawn":
      return { ok: false, reason: "Consent was withdrawn. These photos cannot be shared." };
    case "granted":
      return { ok: true };
    default: {
      const neverState: never = state;
      return { ok: false, reason: neverState };
    }
  }
}

export type CaptureStep = "before" | "consent" | "after" | "caption" | "share" | "shared" | "declined" | "withdrawn";

export function deriveStep(input: {
  hasBefore: boolean;
  consent: ConsentState;
  hasAfter: boolean;
  hasChosenCaption: boolean;
  shared: boolean;
}): CaptureStep {
  if (input.shared) return "shared";
  if (input.consent === "declined") return "declined";
  if (input.consent === "withdrawn") return "withdrawn";
  if (!input.hasBefore) return "before";
  if (input.consent !== "granted") return "consent";
  if (!input.hasAfter) return "after";
  if (!input.hasChosenCaption) return "caption";
  return "share";
}

export function persistedState(step: CaptureStep): string {
  switch (step) {
    case "before":
      return "open";
    case "consent":
      return "before_saved";
    case "after":
      return "consent_granted";
    case "caption":
      return "after_saved";
    case "share":
      return "ready";
    case "shared":
      return "shared";
    case "declined":
      return "declined";
    case "withdrawn":
      return "withdrawn";
    default: {
      const neverStep: never = step;
      return neverStep;
    }
  }
}
