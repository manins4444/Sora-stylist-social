import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterAll, describe, expect, it } from "vitest";
import { composeTransformationReel, makeTestClip, probeVideoBytes, processCaptureVideo } from "@/lib/media/video";
import { REEL_ENDING_SEC, REEL_HEIGHT, REEL_WIDTH } from "@/lib/media/limits";

const dirs: string[] = [];

async function clip(color: string, seconds: number): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "sora-test-"));
  dirs.push(dir);
  const filePath = path.join(dir, "clip.mp4");
  await makeTestClip(color, seconds, filePath);
  return readFile(filePath);
}

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("video processing and reels", () => {
  it("transcodes a capture clip to H.264 MP4 and extracts a poster frame", async () => {
    const processed = await processCaptureVideo(await clip("0x5c3a32", 2), "video/mp4");
    expect(processed.bytes.subarray(4, 8).toString("ascii")).toBe("ftyp");
    expect(processed.durationMs).toBeGreaterThan(1500);
    expect(processed.durationMs).toBeLessThanOrEqual(15_000);
    expect(processed.poster.length).toBeGreaterThan(1000);
    expect(processed.width).toBe(1080);
    expect(processed.height).toBe(1350);
  }, 30_000);

  it("builds a vertical reel with before, after, and a 3-second side-by-side ending", async () => {
    const before = await processCaptureVideo(await clip("0x5c3a32", 2), "video/mp4");
    const after = await processCaptureVideo(await clip("0xd8c2a4", 2), "video/mp4");
    const reel = await composeTransformationReel({
      beforeVideo: before.bytes,
      afterVideo: after.bytes,
      beforePoster: before.poster,
      afterPoster: after.poster,
    });
    const probed = await probeVideoBytes(reel.bytes, "mp4");
    expect(reel.bytes.subarray(4, 8).toString("ascii")).toBe("ftyp");
    expect(probed.codec).toBe("h264");
    expect(probed.width).toBe(REEL_WIDTH);
    expect(probed.height).toBe(REEL_HEIGHT);
    const expectedMin = before.durationMs + after.durationMs + REEL_ENDING_SEC * 1000 - 1500;
    expect(probed.durationMs).toBeGreaterThan(expectedMin);
    expect(reel.durationMs).toBeGreaterThan(REEL_ENDING_SEC * 1000);
  }, 60_000);
});
