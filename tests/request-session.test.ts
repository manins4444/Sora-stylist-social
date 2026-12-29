import { describe, expect, it } from "vitest";
import { readBearerToken, readCookieValue, requestSessionToken } from "@/lib/auth/request-session";
import { assertSameOrigin, loginIssuesToken } from "@/lib/http";
import { appointmentActionLabel } from "@/lib/today/book";
import { SESSION_COOKIE, signSession } from "@/lib/session-token";

describe("mobile session tokens", () => {
  it("reads a bearer token and ignores other authorization schemes", () => {
    expect(readBearerToken("Bearer abc.def")).toBe("abc.def");
    expect(readBearerToken("bearer xyz")).toBe("xyz");
    expect(readBearerToken("Basic abc")).toBeNull();
    expect(readBearerToken(null)).toBeNull();
  });

  it("reads the session cookie from a Cookie header", () => {
    expect(readCookieValue(`theme=light; ${SESSION_COOKIE}=tok%2Ben; other=1`, SESSION_COOKIE)).toBe("tok+en");
    expect(readCookieValue("theme=light", SESSION_COOKIE)).toBeNull();
  });

  it("prefers the Authorization bearer token over the cookie", () => {
    const request = new Request("https://sora.example/api/today", {
      headers: {
        authorization: "Bearer from-header",
        cookie: `${SESSION_COOKIE}=from-cookie`,
      },
    });
    expect(requestSessionToken(request)).toBe("from-header");
  });

  it("does not let X-Sora-Client skip the origin check", async () => {
    const mobile = new Request("https://sora.example/api/auth/login", {
      headers: { "x-sora-client": "ios", origin: "http://localhost:8081", host: "localhost:3000" },
    });
    await expect(assertSameOrigin(mobile)).rejects.toThrow(/bad origin/);
  });

  it("still blocks a browser request from another origin", async () => {
    const request = new Request("https://sora.example/api/today", {
      headers: { origin: "https://evil.example", host: "sora.example" },
    });
    await expect(assertSameOrigin(request)).rejects.toThrow(/bad origin/);
  });

  it("does not skip the origin check for an invalid bearer token", async () => {
    const request = new Request("https://sora.example/api/today", {
      headers: {
        authorization: "Bearer not-a-valid-session",
        origin: "http://localhost:8081",
        host: "localhost:3000",
        cookie: `${SESSION_COOKIE}=stolen`,
      },
    });
    await expect(assertSameOrigin(request)).rejects.toThrow(/bad origin/);
  });

  it("allows a valid bearer request even when Origin does not match", async () => {
    const token = await signSession({
      stylistId: "stylist-1",
      tenantId: "tenant-1",
      role: "stylist",
      name: "Test Stylist",
      staffCode: "test",
    });
    const request = new Request("https://sora.example/api/today", {
      headers: {
        authorization: `Bearer ${token}`,
        origin: "http://localhost:8081",
        host: "localhost:3000",
      },
    });
    await expect(assertSameOrigin(request)).resolves.toBeUndefined();
  });

  it("returns a login token only when the mobile client asks for it", () => {
    expect(loginIssuesToken({})).toBe(false);
    expect(loginIssuesToken({ issueToken: false })).toBe(false);
    expect(loginIssuesToken({ issueToken: "true" })).toBe(false);
    expect(loginIssuesToken({ issueToken: true })).toBe(true);
  });
});

describe("today card labels", () => {
  it("matches the stylist book labels", () => {
    expect(appointmentActionLabel({ status: "cancelled", shared: false, hasBefore: false })).toBe("Cancelled");
    expect(appointmentActionLabel({ status: "booked", shared: true, hasBefore: true })).toBe("Shared");
    expect(appointmentActionLabel({ status: "booked", shared: false, hasBefore: true })).toBe("Add the after");
    expect(appointmentActionLabel({ status: "booked", shared: false, hasBefore: false })).toBe("Before photo");
  });
});
