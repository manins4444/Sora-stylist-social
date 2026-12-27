export type DetectedMedia = "image" | "video" | "unknown";

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Buffer, start: number, length: number): string {
  return bytes.subarray(start, start + length).toString("ascii");
}

export function detectMediaKind(bytes: Buffer, mimeHint?: string | null): DetectedMedia {
  if (bytes.length >= 12) {
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image";
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image";
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image";
    if (ascii(bytes, 0, 3) === "GIF") return "image";
    if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return "video";
    if (ascii(bytes, 4, 4) === "ftyp") return "video";
  }

  const mime = mimeHint?.toLowerCase() ?? "";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "unknown";
}

export function isVideoMime(mimeType: string | null | undefined): boolean {
  return Boolean(mimeType?.toLowerCase().startsWith("video/"));
}

export function extensionForMime(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.includes("webm")) return "webm";
  if (mime.includes("quicktime") || mime.includes("mp4") || mime.includes("m4v")) return "mp4";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  return "jpg";
}
