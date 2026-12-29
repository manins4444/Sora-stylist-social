import { readFile, writeFile } from "fs/promises";
import path from "path";
import { ffmpegBin, runCommand, withTempDir } from "@/lib/media/ffmpeg";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH } from "@/lib/media/limits";
import { probeVideoFile } from "@/lib/media/video";

export async function composeWipeVideo(input: {
  before: Buffer;
  after: Buffer;
  style: "wipe" | "fade";
}): Promise<{ bytes: Buffer; durationMs: number; width: number; height: number }> {
  return withTempDir(async (dir) => {
    const beforePath = path.join(dir, "before.mp4");
    const afterPath = path.join(dir, "after.mp4");
    const output = path.join(dir, "wipe.mp4");
    await writeFile(beforePath, input.before);
    await writeFile(afterPath, input.after);
    const before = await probeVideoFile(beforePath);
    const fade = 0.8;
    const offset = Math.max(0.2, before.durationMs / 1000 - fade);
    const transition = input.style === "wipe" ? "wipeleft" : "fade";
    await runCommand(
      ffmpegBin(),
      [
        "-y",
        "-i",
        beforePath,
        "-i",
        afterPath,
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-filter_complex",
        `[0:v]scale=${REEL_WIDTH}:${REEL_HEIGHT}:force_original_aspect_ratio=increase,crop=${REEL_WIDTH}:${REEL_HEIGHT},setsar=1,fps=${REEL_FPS}[v0];[1:v]scale=${REEL_WIDTH}:${REEL_HEIGHT}:force_original_aspect_ratio=increase,crop=${REEL_WIDTH}:${REEL_HEIGHT},setsar=1,fps=${REEL_FPS}[v1];[v0][v1]xfade=transition=${transition}:duration=${fade}:offset=${offset.toFixed(2)}[v]`,
        "-map",
        "[v]",
        "-map",
        "2:a",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        "-movflags",
        "+faststart",
        output,
      ],
      90_000,
    );
    const probed = await probeVideoFile(output);
    return { bytes: await readFile(output), durationMs: probed.durationMs, width: probed.width || REEL_WIDTH, height: probed.height || REEL_HEIGHT };
  });
}
