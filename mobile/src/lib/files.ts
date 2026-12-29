import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { authHeaderMap } from "@/api/client";
import { apiBaseUrl } from "@/api/config";
import { mediaUrl } from "@/lib/flow";
import { downloadHeaders } from "@/lib/share";

export async function downloadMedia(appointmentId: string, kind: string, version: string | null, fileName: string): Promise<string> {
  const url = mediaUrl(apiBaseUrl(), appointmentId, kind, version);
  const headers = downloadHeaders(await authHeaderMap());
  if (Platform.OS === "web") {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error("Could not load that file.");
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  }
  const folder = new Directory(Paths.cache, "sora-share");
  folder.create({ idempotent: true });
  const destination = new File(folder, fileName);
  const file = await File.downloadFileAsync(url, destination, { headers, idempotent: true });
  if (!file.uri.startsWith("file:")) {
    throw new Error("Could not save that file on this iPhone.");
  }
  return file.uri;
}
