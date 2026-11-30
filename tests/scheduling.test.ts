import { describe, expect, it } from "vitest";
import {
  beforePhotoPrompt,
  isUpNext,
  nextDispatch,
  promptDueAt,
  shouldSendPrompt,
} from "@/lib/scheduling/t15";

const start = new Date("2026-06-15T18:00:00Z");

describe("T-15 scheduling", () => {
  it("is due at 15 minutes before and not a minute earlier", () => {
    expect(promptDueAt(start).toISOString()).toBe("2026-06-15T17:45:00.000Z");
    expect(shouldSendPrompt({ startAt: start, status: "booked", sentAt: null, now: new Date("2026-06-15T17:45:00Z") })).toBe(
      true,
    );
    expect(shouldSendPrompt({ startAt: start, status: "booked", sentAt: null, now: new Date("2026-06-15T17:44:59Z") })).toBe(
      false,
    );
    expect(
      shouldSendPrompt({ startAt: start, status: "checked_in", sentAt: null, now: new Date("2026-06-15T17:50:00Z") }),
    ).toBe(true);
  });

  it("does not send twice, for cancelled visits, or more than an hour after the start", () => {
    expect(
      shouldSendPrompt({
        startAt: start,
        status: "booked",
        sentAt: new Date("2026-06-15T17:45:00Z"),
        now: new Date("2026-06-15T17:46:00Z"),
      }),
    ).toBe(false);
    expect(shouldSendPrompt({ startAt: start, status: "cancelled", sentAt: null, now: new Date("2026-06-15T17:50:00Z") })).toBe(
      false,
    );
    expect(shouldSendPrompt({ startAt: start, status: "completed", sentAt: null, now: new Date("2026-06-15T17:50:00Z") })).toBe(
      false,
    );
    expect(shouldSendPrompt({ startAt: start, status: "booked", sentAt: null, now: new Date("2026-06-15T19:00:00Z") })).toBe(
      true,
    );
    expect(shouldSendPrompt({ startAt: start, status: "booked", sentAt: null, now: new Date("2026-06-15T19:00:01Z") })).toBe(
      false,
    );
  });

  it("clears a sent reminder when the visit moves later and is still upcoming", () => {
    const moved = nextDispatch({
      startAt: new Date("2026-06-15T20:00:00Z"),
      status: "booked",
      existing: { dueAt: promptDueAt(start), sentAt: new Date("2026-06-15T17:45:00Z") },
      now: new Date("2026-06-15T18:00:00Z"),
    });
    expect(moved.sentAt).toBeNull();
    expect(moved.dueAt.toISOString()).toBe("2026-06-15T19:45:00.000Z");

    const unchanged = nextDispatch({
      startAt: start,
      status: "booked",
      existing: { dueAt: promptDueAt(start), sentAt: new Date("2026-06-15T17:45:00Z") },
      now: new Date("2026-06-15T17:50:00Z"),
    });
    expect(unchanged.sentAt?.toISOString()).toBe("2026-06-15T17:45:00.000Z");
  });

  it("uses the first name only in the reminder and lists the visit in Up next", () => {
    expect(beforePhotoPrompt("Maya Lopez")).toBe("Take a before photo of Maya");
    expect(beforePhotoPrompt("  ")).toBe("Take a before photo of your next client");
    expect(beforePhotoPrompt(null)).toBe("Take a before photo of your next client");
    const now = new Date(start.getTime() - 10 * 60 * 1000);
    expect(isUpNext({ startAt: start, status: "booked", hasBefore: false, now })).toBe(true);
    expect(isUpNext({ startAt: start, status: "booked", hasBefore: true, now })).toBe(false);
    expect(isUpNext({ startAt: start, status: "cancelled", hasBefore: false, now })).toBe(false);
    expect(isUpNext({ startAt: start, status: "booked", hasBefore: false, now: new Date(start.getTime() - 50 * 60 * 1000) })).toBe(
      false,
    );
  });
});
