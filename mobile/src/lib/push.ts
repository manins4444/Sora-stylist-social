import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { apiBaseUrl } from "@/api/config";
import { authHeaderMap } from "@/api/client";

export async function registerPhonePush(ask = false): Promise<void> {
  if (Platform.OS === "web") {
    if (ask) await registerWebPush();
    return;
  }
  if (!Device.isDevice) return;
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : ask ? await Notifications.requestPermissionsAsync() : current;
  if (!permission.granted) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const token = await Notifications.getExpoPushTokenAsync(projectId && projectId !== "replace-after-eas-init" ? { projectId } : undefined);
  const headers = await authHeaderMap();
  await fetch(`${apiBaseUrl()}/api/push/expo`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ token: token.data }),
  });
}

async function registerWebPush(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
  const keyResponse = await fetch(`${apiBaseUrl()}/api/push/vapid-public-key`);
  const keyJson = (await keyResponse.json()) as { publicKey?: string | null };
  if (!keyJson.publicKey) return;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return;
  const registration = await navigator.serviceWorker.register("/sw.js");
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey) as BufferSource,
  });
  const headers = await authHeaderMap();
  await fetch(`${apiBaseUrl()}/api/push/subscribe`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
}

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}
