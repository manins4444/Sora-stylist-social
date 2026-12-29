import { appUrl, facebookConfigured, instagramConfigured, tiktokConfigured } from "@/lib/social/config";
import { signPublicMedia } from "@/lib/social/oauth-state";
import type { SocialPlatform } from "@/lib/social/accounts";

const IG_VERSION = "v26.0";

export type PublishResult =
  | { mode: "posted"; platform: SocialPlatform; platformPostId: string }
  | { mode: "handoff"; platform: SocialPlatform; reason: string };

export async function publicMediaUrl(tenantId: string, appointmentId: string, kind: string): Promise<string> {
  const token = await signPublicMedia({ tenantId, appointmentId, kind });
  return `${appUrl()}/api/public/media/${token}`;
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForInstagramContainer(accessToken: string, containerId: string, video: boolean): Promise<boolean> {
  const attempts = video ? 12 : 8;
  const delay = video ? 2500 : 1000;
  for (let i = 0; i < attempts; i += 1) {
    const statusRes = await fetch(
      `https://graph.instagram.com/${IG_VERSION}/${containerId}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`,
    );
    const status = (await statusRes.json()) as { status_code?: string };
    if (status.status_code === "FINISHED" || status.status_code === "PUBLISHED") return true;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") return false;
    await wait(delay);
  }
  return false;
}

export async function publishInstagram(input: {
  accessToken: string;
  igUserId: string;
  caption: string;
  mediaUrl: string;
  video: boolean;
}): Promise<PublishResult> {
  if (!instagramConfigured()) return { mode: "handoff", platform: "instagram", reason: "Instagram posting is not approved yet." };
  const create = await fetch(`https://graph.instagram.com/${IG_VERSION}/${input.igUserId}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      caption: input.caption,
      ...(input.video ? { media_type: "REELS", video_url: input.mediaUrl } : { image_url: input.mediaUrl }),
    }),
  });
  const created = (await create.json()) as { id?: string; error?: { message?: string } };
  if (!create.ok || !created.id) {
    return { mode: "handoff", platform: "instagram", reason: created.error?.message || "Instagram could not take this post." };
  }
  const ready = await waitForInstagramContainer(input.accessToken, created.id, input.video);
  if (!ready) return { mode: "handoff", platform: "instagram", reason: "Instagram could not finish processing this post." };
  const publish = await fetch(`https://graph.instagram.com/${IG_VERSION}/${input.igUserId}/media_publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: created.id }),
  });
  const published = (await publish.json()) as { id?: string; error?: { message?: string } };
  if (!publish.ok || !published.id) {
    return { mode: "handoff", platform: "instagram", reason: published.error?.message || "Instagram could not publish this post." };
  }
  return { mode: "posted", platform: "instagram", platformPostId: published.id };
}

async function waitForTikTok(accessToken: string, publishId: string): Promise<string | null> {
  for (let i = 0; i < 10; i += 1) {
    const response = await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ publish_id: publishId }),
    });
    const data = (await response.json()) as { data?: { status?: string; publicaly_available_post_id?: string[]; fail_reason?: string } };
    if (data.data?.status === "PUBLISH_COMPLETE") return data.data.publicaly_available_post_id?.[0] ?? publishId;
    if (data.data?.status === "FAILED") return null;
    await wait(1500);
  }
  return publishId;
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
  const creatorJson = (await creator.json()) as {
    data?: {
      privacy_level_options?: string[];
      comment_disabled?: boolean;
      duet_disabled?: boolean;
      stitch_disabled?: boolean;
      max_video_post_duration_sec?: number;
    };
    error?: { message?: string; code?: string };
  };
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
        post_info: {
          title: input.caption.slice(0, 2200),
          privacy_level: privacy,
          disable_comment: Boolean(creatorJson.data?.comment_disabled),
          disable_duet: Boolean(creatorJson.data?.duet_disabled),
          disable_stitch: Boolean(creatorJson.data?.stitch_disabled),
        },
        source_info: { source: "PULL_FROM_URL", video_url: input.mediaUrl },
      }),
    });
    const body = (await init.json()) as { data?: { publish_id?: string }; error?: { message?: string } };
    if (!init.ok || !body.data?.publish_id) {
      return { mode: "handoff", platform: "tiktok", reason: body.error?.message || "TikTok could not take this video." };
    }
    const postId = await waitForTikTok(input.accessToken, body.data.publish_id);
    if (!postId) return { mode: "handoff", platform: "tiktok", reason: "TikTok could not finish this video." };
    return { mode: "posted", platform: "tiktok", platformPostId: postId };
  }
  const init = await fetch("https://open.tiktokapis.com/v2/post/publish/content/init/", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({
      post_info: {
        title: input.caption.slice(0, 90),
        description: input.caption.slice(0, 2200),
        privacy_level: privacy,
        disable_comment: Boolean(creatorJson.data?.comment_disabled),
        auto_add_music: true,
      },
      source_info: { source: "PULL_FROM_URL", photo_images: [input.mediaUrl], photo_cover_index: 0 },
      post_mode: "DIRECT_POST",
      media_type: "PHOTO",
    }),
  });
  const body = (await init.json()) as { data?: { publish_id?: string }; error?: { message?: string } };
  if (!init.ok || !body.data?.publish_id) {
    return { mode: "handoff", platform: "tiktok", reason: body.error?.message || "TikTok could not take this picture." };
  }
  const postId = await waitForTikTok(input.accessToken, body.data.publish_id);
  if (!postId) return { mode: "handoff", platform: "tiktok", reason: "TikTok could not finish this picture." };
  return { mode: "posted", platform: "tiktok", platformPostId: postId };
}

export async function publishFacebook(input: {
  accessToken: string;
  pageId: string;
  caption: string;
  mediaUrl: string;
  video: boolean;
}): Promise<PublishResult> {
  if (!facebookConfigured()) return { mode: "handoff", platform: "facebook", reason: "Facebook posting is not approved yet." };
  const endpoint = input.video
    ? `https://graph.facebook.com/${IG_VERSION}/${input.pageId}/videos`
    : `https://graph.facebook.com/${IG_VERSION}/${input.pageId}/photos`;
  const body = new URLSearchParams({
    access_token: input.accessToken,
    ...(input.video ? { file_url: input.mediaUrl, description: input.caption } : { url: input.mediaUrl, caption: input.caption }),
  });
  const response = await fetch(endpoint, { method: "POST", body });
  const data = (await response.json()) as { id?: string; post_id?: string; error?: { message?: string } };
  const postId = data.post_id ?? data.id;
  if (!response.ok || !postId) {
    return { mode: "handoff", platform: "facebook", reason: data.error?.message || "Facebook could not take this post." };
  }
  return { mode: "posted", platform: "facebook", platformPostId: postId };
}

export async function fetchInstagramEngagement(accessToken: string, mediaId: string) {
  const response = await fetch(
    `https://graph.instagram.com/${IG_VERSION}/${mediaId}?fields=like_count,comments_count&access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!response.ok) return null;
  const data = (await response.json()) as { like_count?: number; comments_count?: number };
  const insights = await fetch(
    `https://graph.instagram.com/${IG_VERSION}/${mediaId}/insights?metric=views,shares&access_token=${encodeURIComponent(accessToken)}`,
  );
  let views: number | null = null;
  let shares: number | null = null;
  if (insights.ok) {
    const payload = (await insights.json()) as { data?: Array<{ name?: string; values?: Array<{ value?: number }> }> };
    views = payload.data?.find((item) => item.name === "views")?.values?.[0]?.value ?? null;
    shares = payload.data?.find((item) => item.name === "shares")?.values?.[0]?.value ?? null;
  }
  return { likes: data.like_count ?? null, comments: data.comments_count ?? null, views, shares };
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
