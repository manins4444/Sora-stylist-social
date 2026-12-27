import { describe, expect, it } from "vitest";
import { detectMediaKind } from "@/lib/media/detect";
import { pickRecorderMime, recorderFileName } from "@/lib/media/recorder";

describe("media type detection", () => {
  it("recognizes jpeg, png, mp4, and webm from magic bytes", () => {
    expect(detectMediaKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image");
    expect(detectMediaKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image");
    const mp4 = Buffer.alloc(12);
    mp4.write("ftyp", 4);
    expect(detectMediaKind(mp4)).toBe("video");
    expect(detectMediaKind(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("video");
  });

  it("falls back to the MIME hint when bytes are inconclusive", () => {
    expect(detectMediaKind(Buffer.from("not-media"), "video/quicktime")).toBe("video");
    expect(detectMediaKind(Buffer.from("not-media"), "image/heic")).toBe("image");
    expect(detectMediaKind(Buffer.from("not-media"))).toBe("unknown");
  });
});

describe("MediaRecorder MIME selection", () => {
  it("prefers mp4 on Safari-style support and webm on Chrome-style support", () => {
    expect(pickRecorderMime((mime) => mime.startsWith("video/mp4"))).toBe("video/mp4;codecs=avc1.42E01E");
    expect(pickRecorderMime((mime) => mime.startsWith("video/webm"))).toBe("video/webm;codecs=vp9,opus");
    expect(pickRecorderMime(() => false)).toBeNull();
  });

  it("names uploaded clips from the blob type", () => {
    expect(recorderFileName("before", "video/mp4")).toBe("before.mp4");
    expect(recorderFileName("after", "video/webm;codecs=vp8")).toBe("after.webm");
    expect(recorderFileName("before", "image/jpeg")).toBe("before.jpg");
  });
});
