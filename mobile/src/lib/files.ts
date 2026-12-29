import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { authHeaderMap } from "@/api/client";
import { apiBaseUrl } from "@/api/config";
import { mediaUrl } from "@/lib/flow";

export async function downloadMedia(appointmentId: string, kind: string, version: string | null, fileName: string): Promise<string> {
  const url = mediaUrl(apiBaseUrl(), appointmentId, kind, version);
  if (Platform.OS === "web") {
    const headers = await authHeaderMap();
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error("Could not load that file.");
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  }
  const folder = new Directory(Paths.cache, "sora-share");
  folder.create({ idempotent: true });
  const destination = new File(folder, fileName);
  const headers = await authHeaderMap();
  const file = await File.downloadFileAsync(url, destination, { headers, idempotent: true });
  return file.uri;
}
