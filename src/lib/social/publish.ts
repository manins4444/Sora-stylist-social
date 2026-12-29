import { appUrl, instagramConfigured, tiktokConfigured } from "@/lib/social/config";
import { signPublicMedia } from "@/lib/social/oauth-state";
import type { SocialPlatform } from "@/lib/social/accounts";

export type PublishResult =
  | { mode: "posted"; platform: SocialPlatform; platformPostId: string }
  | { mode: "handoff"; platform: SocialPlatform; reason: string };

export async function publicMediaUrl(tenantId: string, appointmentId: string, kind: string): Promise<string> {
  const token = await signPublicMedia({ tenantId, appointmentId, kind });
  return `${appUrl()}/api/public/media/${token}`;
}

export async function publishInstagram(input: {
  accessToken: string;
  igUserId: string;
  caption: string;
  mediaUrl: string;
  video: boolean;
}): Promise<PublishResult> {
  if (!instagramConfigured()) return { mode: "handoff", platform: "instagram", reason: "Instagram posting is not approved yet." };
  const create = await fetch(`https://graph.instagram.com/v21.0/${input.igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      access_token: input.accessToken,
      caption: input.caption,
      ...(input.video ? { media_type: "REELS", video_url: input.mediaUrl } : { image_url: input.mediaUrl }),
    }),
  });
  const created = (await create.json()) as { id?: string; error?: { message?: string } };
  if (!create.ok || !created.id) {
    return { mode: "handoff", platform: "instagram", reason: created.error?.message || "Instagram could not take this post." };
  }
  if (input.video) {
    for (let i = 0; i < 8; i += 1) {
      const statusRes = await fetch(`https://graph.instagram.com/v21.0/${created.id}?fields=status_code&access_token=${encodeURIComponent(input.accessToken)}`);
      const status = (await statusRes.json()) as { status_code?: string };
      if (status.status_code === "FINISHED") break;
      if (status.status_code === "ERROR") return { mode: "handoff", platform: "instagram", reason: "Instagram could not finish the video." };
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  const publish = await fetch(`https://graph.instagram.com/v21.0/${input.igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ access_token: input.accessToken, creation_id: created.id }),
  });
  const published = (await publish.json()) as { id?: string; error?: { message?: string } };
  if (!publish.ok || !published.id) {
    return { mode: "handoff", platform: "instagram", reason: published.error?.message || "Instagram could not publish this post." };
  }
  return { mode: "posted", platform: "instagram", platformPostId: published.id };
}

export async function publishTikTok(input: {
  accessToken: string;
  caption: string;
  mediaUrl: string;
  video: boolean;
}): Promise<PublishResult> {
  if (!tiktokConfigured()) return { mode: "handoff", platform: "tiktok", reason: "TikTok posting is not approved yet." };
  const creator = await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
  });
  const creatorJson = (await creator.json()) as { data?: { privacy_level_options?: string[] }; error?: { message?: string } };
  const privacy = creatorJson.data?.privacy_level_options?.includes("PUBLIC_TO_EVERYONE")
    ? "PUBLIC_TO_EVERYONE"
    : creatorJson.data?.privacy_level_options?.[0];
  if (!creator.ok || !privacy) {
    return { mode: "handoff", platform: "tiktok", reason: creatorJson.error?.message || "TikTok could not check this account." };
  }
  if (input.video) {
    const init = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
      method: "POST",
      headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({
        post_info: { title: input.caption.slice(0, 2200), privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false },
        source_info: { source: "PULL_FROM_URL", video_url: input.mediaUrl },
      }),
    });
    const body = (await init.json()) as { data?: { publish_id?: string }; error?: { message?: string } };
    if (!init.ok || !body.data?.publish_id) {
      return { mode: "handoff", platform: "tiktok", reason: body.error?.message || "TikTok could not take this video." };
    }
    return { mode: "posted", platform: "tiktok", platformPostId: body.data.publish_id };
  }
  const init = await fetch("https://open.tiktokapis.com/v2/post/publish/content/init/", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({
      post_info: { title: input.caption.slice(0, 90), description: input.caption.slice(0, 2200), privacy_level: privacy, auto_add_music: true },
      source_info: { source: "PULL_FROM_URL", photo_images: [input.mediaUrl], photo_cover_index: 0 },
      post_mode: "DIRECT_POST",
      media_type: "PHOTO",
    }),
  });
  const body = (await init.json()) as { data?: { publish_id?: string }; error?: { message?: string } };
  if (!init.ok || !body.data?.publish_id) {
    return { mode: "handoff", platform: "tiktok", reason: body.error?.message || "TikTok could not take this picture." };
  }
  return { mode: "posted", platform: "tiktok", platformPostId: body.data.publish_id };
}

export async function fetchInstagramEngagement(accessToken: string, mediaId: string) {
  const response = await fetch(
    `https://graph.instagram.com/v21.0/${mediaId}?fields=like_count,comments_count&access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!response.ok) return null;
  const data = (await response.json()) as { like_count?: number; comments_count?: number };
  return { likes: data.like_count ?? null, comments: data.comments_count ?? null, views: null, shares: null };
}

export async function fetchTikTokEngagement(accessToken: string, videoId: string) {
  const response = await fetch("https://open.tiktokapis.com/v2/video/query/?fields=id,like_count,comment_count,share_count,view_count", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ filters: { video_ids: [videoId] } }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { data?: { videos?: Array<{ like_count?: number; comment_count?: number; share_count?: number; view_count?: number }> } };
  const video = data.data?.videos?.[0];
  if (!video) return null;
  return {
    likes: video.like_count ?? null,
    comments: video.comment_count ?? null,
    views: video.view_count ?? null,
    shares: video.share_count ?? null,
  };
}
