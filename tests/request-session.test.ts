import { describe, expect, it } from "vitest";
import {
  isMobileClient,
  readBearerToken,
  readCookieValue,
  requestSessionToken,
} from "@/lib/auth/request-session";
import { assertSameOrigin } from "@/lib/http";
import { appointmentActionLabel } from "@/lib/today/book";
import { SESSION_COOKIE } from "@/lib/session-token";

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

  it("treats X-Sora-Client: ios as a native client", () => {
    const mobile = new Request("https://sora.example/api/auth/login", {
      headers: { "x-sora-client": "ios", origin: "http://localhost:8081", host: "localhost:3000" },
    });
    expect(isMobileClient(mobile)).toBe(true);
    expect(() => assertSameOrigin(mobile)).not.toThrow();
  });

  it("still blocks a browser request from another origin", () => {
    const request = new Request("https://sora.example/api/today", {
      headers: { origin: "https://evil.example", host: "sora.example" },
    });
    expect(() => assertSameOrigin(request)).toThrow(/bad origin/);
  });

  it("allows a bearer request even when Origin does not match", () => {
    const request = new Request("https://sora.example/api/today", {
      headers: {
        authorization: "Bearer session-token",
        origin: "http://localhost:8081",
        host: "localhost:3000",
      },
    });
    expect(() => assertSameOrigin(request)).not.toThrow();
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
