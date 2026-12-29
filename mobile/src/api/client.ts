import { Platform } from "react-native";
import { File } from "expo-file-system";
import { apiBaseUrl } from "@/api/config";
import { readToken } from "@/api/session-store";
import type { CaptureView, CapturedMedia, DashboardReport, Likeness, SessionInfo, SocialStatus, TodayBook } from "@/api/types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const token = await readToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function parseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = await authHeaders(
    init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
  );
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers ?? {}),
    },
  });
  const data = await parseJson<T & { error?: string }>(response).catch(() => ({ error: "Could not read the salon server." }) as T & { error?: string });
  if (!response.ok) {
    throw new ApiError(data.error || "Something went wrong. Try again.", response.status);
  }
  return data;
}

export async function login(staffCode: string, pin: string): Promise<{ token: string; session: SessionInfo; redirect: string }> {
  const data = await request<{ token?: string; session?: SessionInfo; redirect?: string; error?: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ staffCode, pin, issueToken: true }),
  });
  if (!data.token || !data.session) throw new ApiError("This salon server needs the mobile sign-in update.", 500);
  return { token: data.token, session: data.session, redirect: data.redirect ?? "/today" };
}

export async function fetchSession(): Promise<SessionInfo> {
  const data = await request<{ session: SessionInfo }>("/api/session");
  return data.session;
}

export async function fetchToday(): Promise<TodayBook> {
  return request<TodayBook>("/api/today");
}

export async function startWalkIn(input: { clientFirstName: string; serviceName: string }): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView; appointmentId?: string }>("/api/capture/walk-in", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!data.view) throw new ApiError("Could not start the capture.", 500);
  return data.view;
}

export async function fetchCapture(appointmentId: string): Promise<CaptureView> {
  const data = await request<{ view: CaptureView }>(`/api/capture/${appointmentId}`);
  return data.view;
}

export function nativeUploadPart(uri: string): File {
  return new File(uri);
}

async function appendCapture(body: FormData, media: CapturedMedia): Promise<void> {
  if (Platform.OS === "web") {
    const response = await fetch(media.uri);
    body.append("photo", await response.blob(), media.fileName);
    return;
  }
  // Expo SDK 58 fetch rejects React Native's { uri, name, type } FormData parts.
  body.append("photo", nativeUploadPart(media.uri) as unknown as Blob);
}

export async function uploadCapture(appointmentId: string, kind: "before" | "after", media: CapturedMedia): Promise<CaptureView> {
  const body = new FormData();
  await appendCapture(body, media);
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/${kind}`, {
    method: "POST",
    body,
  });
  if (!data.view) throw new ApiError("Could not save that shot.", 500);
  return data.view;
}

export async function saveConsent(
  appointmentId: string,
  input: { accepted: true; likeness: Likeness; signature: string } | { accepted: false },
): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/consent`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!data.view) throw new ApiError("Could not save consent.", 500);
  return data.view;
}

export async function saveCaption(appointmentId: string, captionId: string, text: string): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/caption`, {
    method: "POST",
    body: JSON.stringify({ captionId, text }),
  });
  if (!data.view) throw new ApiError("Could not save the caption.", 500);
  return data.view;
}

export async function recordShare(
  appointmentId: string,
  outcome: "handed_off" | "downloaded" | "cancelled",
  channel: "instagram_share_sheet" | "tiktok_share_sheet" | "facebook_share_sheet" = "instagram_share_sheet",
): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/share`, {
    method: "POST",
    body: JSON.stringify({ outcome, channel }),
  });
  if (!data.view) throw new ApiError("Could not log the share.", 500);
  return data.view;
}

export async function saveLook(appointmentId: string, look: Record<string, unknown>): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/look`, {
    method: "POST",
    body: JSON.stringify(look),
  });
  if (!data.view) throw new ApiError("Could not update the look.", 500);
  return data.view;
}

export async function lookAction(appointmentId: string, action: "undo" | "reset" | "enhance"): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/look`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });
  if (!data.view) throw new ApiError("Could not update the look.", 500);
  return data.view;
}

export async function saveDefaultLook(look: Record<string, unknown>): Promise<void> {
  await request("/api/look/default", { method: "POST", body: JSON.stringify(look) });
}

export async function createShareLink(appointmentId: string): Promise<string> {
  const data = await request<{ url?: string }>(`/api/capture/${appointmentId}/share-link`, { method: "POST" });
  if (!data.url) throw new ApiError("Could not make that link.", 500);
  return data.url;
}

export async function publishPost(
  appointmentId: string,
  platform: "instagram" | "tiktok" | "facebook" | "both" | "connected",
): Promise<{ mode: "posted" | "partial" | "handoff"; reason?: string; view?: CaptureView }> {
  return request(`/api/capture/${appointmentId}/publish`, {
    method: "POST",
    body: JSON.stringify({ platform }),
  });
}

export async function fetchSocialStatus(): Promise<SocialStatus> {
  return request<SocialStatus>("/api/social/status");
}

export async function startSocialConnect(platform: "instagram" | "tiktok" | "facebook"): Promise<string> {
  const data = await request<{ url?: string }>(`/api/social/${platform}/start`);
  if (!data.url) throw new ApiError("Could not start the account connection.", 500);
  return data.url;
}

export type OnboardingProfile = {
  name: string;
  email: string;
  phone: string;
  dailyCaptureGoal: number;
  dailyPostGoal: number;
  bookingUrl: string;
  salonBookingUrl: string;
  onboarded: boolean;
};

export async function fetchOnboarding(): Promise<OnboardingProfile> {
  return request<OnboardingProfile>("/api/onboarding");
}

export async function saveOnboarding(body: Record<string, unknown>): Promise<OnboardingProfile> {
  return request<OnboardingProfile>("/api/onboarding", { method: "POST", body: JSON.stringify(body) });
}

export async function fetchDashboard(): Promise<DashboardReport> {
  return request<DashboardReport>("/api/dashboard");
}

export async function saveDashboardPreferences(input: {
  channel?: string;
  email?: string;
  phone?: string;
  weeklyOptOut?: boolean;
}): Promise<void> {
  await request("/api/dashboard/preferences", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function authHeaderMap(): Promise<Record<string, string>> {
  return authHeaders();
}
