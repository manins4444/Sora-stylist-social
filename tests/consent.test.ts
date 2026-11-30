import { describe, expect, it } from "vitest";
import {
  assertShareAllowed,
  deriveStep,
  privacyEffect,
  resolveConsent,
} from "@/lib/consent/policy";
import { firstNameExpiry, shouldDeleteUnusedPhotos, shouldRedactFirstName } from "@/lib/privacy";

describe("consent gating", () => {
  it("blocks sharing until a grant is the latest event", () => {
    expect(resolveConsent([])).toBe("none");
    expect(assertShareAllowed("none").ok).toBe(false);
    expect(privacyEffect("none", false).deleteStoredPhotos).toBe(false);

    const granted = resolveConsent([{ event: "granted", at: new Date("2026-06-01T15:00:00Z") }]);
    expect(granted).toBe("granted");
    expect(assertShareAllowed(granted)).toEqual({ ok: true });
    expect(privacyEffect(granted, false)).toEqual({
      shareAllowed: true,
      deleteStoredPhotos: false,
      manualTakedown: false,
    });
  });

  it("deletes photos when the client declines and blocks sharing", () => {
    const state = resolveConsent([
      { event: "granted", at: new Date("2026-06-01T15:00:00Z") },
      { event: "declined", at: new Date("2026-06-01T15:05:00Z") },
    ]);
    expect(state).toBe("declined");
    expect(assertShareAllowed(state).ok).toBe(false);
    expect(privacyEffect(state, false).deleteStoredPhotos).toBe(true);
    expect(deriveStep({ hasBefore: true, consent: state, hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "declined",
    );
  });

  it("stops a new share after withdrawal and flags a manual takedown if it was already shared", () => {
    const state = resolveConsent([
      { event: "granted", at: new Date("2026-06-01T15:00:00Z") },
      { event: "withdrawn", at: new Date("2026-06-01T18:00:00Z") },
    ]);
    expect(assertShareAllowed(state).ok).toBe(false);
    expect(privacyEffect(state, true)).toEqual({
      shareAllowed: false,
      deleteStoredPhotos: true,
      manualTakedown: true,
    });
    expect(privacyEffect(state, false).manualTakedown).toBe(false);
    expect(
      deriveStep({ hasBefore: true, consent: state, hasAfter: true, hasChosenCaption: true, shared: true }),
    ).toBe("shared");
    expect(
      deriveStep({ hasBefore: true, consent: state, hasAfter: true, hasChosenCaption: true, shared: false }),
    ).toBe("withdrawn");
  });

  it("walks the capture steps and keeps an unshared visit on consent", () => {
    expect(deriveStep({ hasBefore: false, consent: "none", hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "before",
    );
    expect(deriveStep({ hasBefore: true, consent: "none", hasAfter: false, hasChosenCaption: false, shared: false })).toBe(
      "consent",
    );
    expect(
      deriveStep({ hasBefore: true, consent: "granted", hasAfter: false, hasChosenCaption: false, shared: false }),
    ).toBe("after");
    expect(
      deriveStep({ hasBefore: true, consent: "granted", hasAfter: true, hasChosenCaption: false, shared: false }),
    ).toBe("caption");
    expect(
      deriveStep({ hasBefore: true, consent: "granted", hasAfter: true, hasChosenCaption: true, shared: false }),
    ).toBe("share");
  });

  it("expires first names after 24 hours and unused photos after 90 days", () => {
    const start = new Date("2026-06-01T15:00:00Z");
    const expiry = firstNameExpiry(start);
    expect(expiry.toISOString()).toBe("2026-06-02T15:00:00.000Z");
    expect(shouldRedactFirstName({ piiExpiresAt: expiry, now: new Date("2026-06-02T15:00:00Z"), alreadyRedacted: false })).toBe(
      true,
    );
    expect(shouldRedactFirstName({ piiExpiresAt: expiry, now: new Date("2026-06-02T14:00:00Z"), alreadyRedacted: false })).toBe(
      false,
    );
    const created = new Date("2026-01-01T00:00:00Z");
    expect(
      shouldDeleteUnusedPhotos({
        shared: false,
        createdAt: created,
        now: new Date("2026-04-02T00:00:00Z"),
        alreadyDeleted: false,
      }),
    ).toBe(true);
    expect(
      shouldDeleteUnusedPhotos({
        shared: true,
        createdAt: created,
        now: new Date("2026-06-01T00:00:00Z"),
        alreadyDeleted: false,
      }),
    ).toBe(false);
  });
});
