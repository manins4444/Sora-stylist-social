import { notifyDryRun } from "@/lib/notify/send";

export async function sendExpoPush(token: string, title: string, body: string, url = "/dashboard"): Promise<boolean> {
  if (notifyDryRun()) return false;
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ to: token, title, body, sound: "default", data: { url } }),
  });
  return response.ok;
}
