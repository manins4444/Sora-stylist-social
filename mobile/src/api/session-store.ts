import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { SessionInfo } from "@/api/types";

const TOKEN_KEY = "sora_session_token";
const SESSION_KEY = "sora_session_info";

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return globalThis.localStorage?.getItem(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveSession(token: string, session: SessionInfo): Promise<void> {
  await setItem(TOKEN_KEY, token);
  await setItem(SESSION_KEY, JSON.stringify(session));
}

export async function readToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

export async function readStoredSession(): Promise<SessionInfo | null> {
  const raw = await getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionInfo;
    if (!parsed?.name || !parsed.staffCode || (parsed.role !== "stylist" && parsed.role !== "manager")) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await deleteItem(TOKEN_KEY);
  await deleteItem(SESSION_KEY);
}
