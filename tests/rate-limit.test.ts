import { describe, expect, it } from "vitest";
import { evaluateLockout, failuresInWindow, LOGIN_MAX_FAILURES } from "@/lib/auth/rate-limit";

describe("sign-in rate limit", () => {
  it("locks after five failures inside 15 minutes", () => {
    const now = new Date("2026-06-15T18:00:00Z");
    const attempts = Array.from({ length: 5 }, (_, index) => ({
      at: new Date(now.getTime() - index * 60 * 1000),
      success: false,
    }));
    expect(failuresInWindow(attempts, now)).toBe(LOGIN_MAX_FAILURES);
    expect(evaluateLockout(5)).toEqual({ locked: true, remaining: 0 });
    expect(evaluateLockout(4)).toEqual({ locked: false, remaining: 1 });
    const stale = [{ at: new Date(now.getTime() - 16 * 60 * 1000), success: false }];
    expect(failuresInWindow([...stale, { at: now, success: true }], now)).toBe(0);
  });
});
