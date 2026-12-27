import { actionFailed, authed, isSession } from "@/lib/api";
import { readPhoto, type ReadableMediaKind } from "@/lib/capture/actions";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

const KINDS: ReadableMediaKind[] = ["before", "after", "composite", "signature", "reel", "before_poster", "after_poster"];

function isKind(value: string): value is ReadableMediaKind {
  return KINDS.includes(value as ReadableMediaKind);
}

function rangedVideo(bytes: Buffer, mimeType: string, rangeHeader: string | null): Response {
  const size = bytes.length;
  const headers = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  };
  if (!rangeHeader) {
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Length": String(size) },
    });
  }
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  if (!match) {
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Length": String(size) },
    });
  }
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= size || start > end) {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${size}` },
    });
  }
  const slice = bytes.subarray(start, end + 1);
  return new Response(new Uint8Array(slice), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(slice.length),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    },
  });
}

export async function GET(request: Request, context: { params: Promise<{ id: string; kind: string }> }) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const { id, kind } = await context.params;
    if (!isKind(kind)) {
      return jsonError("That photo is not available.", 404);
    }
    const photo = await readPhoto(session, id, kind);
    if (!photo) return jsonError("That photo is not available.", 404);
    if (photo.mimeType.startsWith("video/")) {
      return rangedVideo(photo.bytes, photo.mimeType, request.headers.get("range"));
    }
    return new Response(new Uint8Array(photo.bytes), {
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return actionFailed(error);
  }
}
