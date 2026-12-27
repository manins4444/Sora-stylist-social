export const RECORDER_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

export function pickRecorderMime(isTypeSupported: (mime: string) => boolean): string | null {
  for (const mime of RECORDER_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // Some browsers throw on unknown codec strings.
    }
  }
  return null;
}

export function recorderFileName(kind: "before" | "after", mimeType: string): string {
  if (mimeType.includes("mp4")) return `${kind}.mp4`;
  if (mimeType.includes("webm")) return `${kind}.webm`;
  if (mimeType.startsWith("video/")) return `${kind}.mp4`;
  return `${kind}.jpg`;
}
