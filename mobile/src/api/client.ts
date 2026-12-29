import { Platform } from "react-native";
import { File } from "expo-file-system";
import { apiBaseUrl } from "@/api/config";
import { readToken } from "@/api/session-store";
import type { CaptureView, CapturedMedia, Likeness, SessionInfo, TodayBook } from "@/api/types";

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
): Promise<CaptureView> {
  const data = await request<{ view?: CaptureView }>(`/api/capture/${appointmentId}/share`, {
    method: "POST",
    body: JSON.stringify({ outcome }),
  });
  if (!data.view) throw new ApiError("Could not log the share.", 500);
  return data.view;
}

export async function authHeaderMap(): Promise<Record<string, string>> {
  return authHeaders();
}
