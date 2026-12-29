import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchInstagramEngagement, publishInstagram, publishTikTok } from "@/lib/social/publish";
import { refreshTikTokToken } from "@/lib/social/tokens";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.INSTAGRAM_APP_ID;
  delete process.env.INSTAGRAM_APP_SECRET;
  delete process.env.TIKTOK_CLIENT_KEY;
  delete process.env.TIKTOK_CLIENT_SECRET;
});

describe("platform publishing", () => {
  it("waits until Instagram finishes processing before publishing", async () => {
    process.env.INSTAGRAM_APP_ID = "ig";
    process.env.INSTAGRAM_APP_SECRET = "secret";
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url));
        if (String(url).includes("/media_publish")) return Response.json({ id: "media-1" });
        if (String(url).includes("/media")) return Response.json({ id: "container-1" });
        if (String(url).includes("status_code")) return Response.json({ status_code: "FINISHED" });
        return Response.json({});
      }),
    );
    const result = await publishInstagram({
      accessToken: "token",
      igUserId: "ig-user",
      caption: "A caption",
      mediaUrl: "https://example.com/photo.jpg",
      video: false,
    });
    expect(result).toEqual({ mode: "posted", platform: "instagram", platformPostId: "media-1" });
    expect(calls.some((url) => url.includes("status_code"))).toBe(true);
  });

  it("queries TikTok creator info and waits for publish status", async () => {
    process.env.TIKTOK_CLIENT_KEY = "tt";
    process.env.TIKTOK_CLIENT_SECRET = "secret";
    const bodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        bodies.push(String(url));
        if (String(url).includes("creator_info")) {
          return Response.json({
            data: {
              privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
              comment_disabled: true,
              duet_disabled: true,
              stitch_disabled: false,
            },
          });
        }
        if (String(url).includes("/video/init/")) {
          const payload = JSON.parse(String(init?.body ?? "{}")) as { post_info?: { privacy_level?: string; disable_comment?: boolean } };
          expect(payload.post_info?.privacy_level).toBe("PUBLIC_TO_EVERYONE");
          expect(payload.post_info?.disable_comment).toBe(true);
          return Response.json({ data: { publish_id: "pub-1" } });
        }
        if (String(url).includes("status/fetch")) {
          return Response.json({ data: { status: "PUBLISH_COMPLETE", publicaly_available_post_id: ["video-9"] } });
        }
        return Response.json({});
      }),
    );
    const result = await publishTikTok({
      accessToken: "token",
      caption: "A caption",
      mediaUrl: "https://example.com/reel.mp4",
      video: true,
    });
    expect(result).toEqual({ mode: "posted", platform: "tiktok", platformPostId: "video-9" });
    expect(bodies.some((url) => url.includes("creator_info"))).toBe(true);
  });

  it("refreshes a TikTok token and reads Instagram engagement", async () => {
    process.env.TIKTOK_CLIENT_KEY = "tt";
    process.env.TIKTOK_CLIENT_SECRET = "secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/oauth/token/")) {
          return Response.json({ access_token: "new", refresh_token: "rotated", expires_in: 7200 });
        }
        if (String(url).includes("/insights")) {
          return Response.json({ data: [{ name: "views", values: [{ value: 12 }] }, { name: "shares", values: [{ value: 2 }] }] });
        }
        return Response.json({ like_count: 4, comments_count: 1 });
      }),
    );
    const refreshed = await refreshTikTokToken("old");
    expect(refreshed?.refreshToken).toBe("rotated");
    const stats = await fetchInstagramEngagement("token", "media-1");
    expect(stats).toEqual({ likes: 4, comments: 1, views: 12, shares: 2 });
  });
});
