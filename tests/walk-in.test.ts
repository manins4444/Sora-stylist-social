import { describe, expect, it } from "vitest";
import { templateCaptionGenerator } from "@/lib/captions/template";
import { validateCaption, type CaptionContext } from "@/lib/captions/prompt";
import {
  DEFAULT_WALK_IN_SERVICE,
  isWalkInProvider,
  normalizeWalkInFirstName,
  normalizeWalkInInput,
  normalizeWalkInServiceName,
  walkInTimeLabel,
  WALK_IN_PROVIDER,
} from "@/lib/capture/walk-in";
import { deriveStep } from "@/lib/consent/policy";
import { displayFirstName } from "@/lib/privacy";
import { SALON } from "@/lib/salon";

const walkInContext: CaptionContext = {
  salonName: SALON.name,
  salonVoice: SALON.voice,
  stylistDisplayName: "Test Stylist",
  stylistHandle: "",
  serviceNames: [DEFAULT_WALK_IN_SERVICE],
  city: SALON.city,
  bookingLink: SALON.bookingUrl,
  salonPhone: SALON.phone,
  editDisclosure: SALON.disclosure,
  hashtagPool: [...SALON.hashtags],
  bannedWords: [...SALON.bannedWords],
  language: "en",
  emojiAllowed: false,
};

describe("walk-in capture defaults", () => {
  it("starts with Client and Walk-in when the optional fields are blank", () => {
    expect(normalizeWalkInInput({})).toEqual({ clientFirstName: "", serviceName: DEFAULT_WALK_IN_SERVICE });
    expect(normalizeWalkInInput({ clientFirstName: "  ", serviceName: "" })).toEqual({
      clientFirstName: "",
      serviceName: DEFAULT_WALK_IN_SERVICE,
    });
    expect(displayFirstName(normalizeWalkInFirstName(""))).toBe("Client");
    expect(isWalkInProvider(WALK_IN_PROVIDER)).toBe(true);
    expect(isWalkInProvider("demo")).toBe(false);
    expect(walkInTimeLabel("2:15 PM")).toBe("Walk-in · 2:15 PM");
  });

  it("keeps only the first name and a trimmed service", () => {
    expect(normalizeWalkInFirstName("Maya Chen")).toBe("Maya");
    expect(normalizeWalkInServiceName("  Full   Balayage ")).toBe("Full Balayage");
  });

  it("walks the same before, consent, after, caption, and share steps as a booked visit", () => {
    expect(deriveStep({ hasBefore: false, consent: "none", hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "before",
    );
    expect(deriveStep({ hasBefore: true, consent: "none", hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "consent",
    );
    expect(deriveStep({ hasBefore: true, consent: "granted", hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "after",
    );
    expect(deriveStep({ hasBefore: true, consent: "granted", hasAfter: true, hasChosenCaption: false, shared: false })).toBe(
      "caption",
    );
    expect(deriveStep({ hasBefore: true, consent: "granted", hasAfter: true, hasChosenCaption: true, shared: false })).toBe(
      "share",
    );
    expect(deriveStep({ hasBefore: true, consent: "granted", hasAfter: true, hasChosenCaption: true, shared: true })).toBe(
      "shared",
    );
  });

  it("writes three valid captions for a default Walk-in service", async () => {
    const drafts = await templateCaptionGenerator.generate(walkInContext, { blockedNames: [] });
    expect(drafts).toHaveLength(3);
    for (const draft of drafts) {
      expect(validateCaption(draft.text, walkInContext, [])).toEqual({ ok: true });
      expect(draft.text).toContain(DEFAULT_WALK_IN_SERVICE);
      expect(draft.text).toContain("Test Stylist");
    }
  });
});
