import { readFile, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { HONEST_FIX, applyHonestFix } from "@/lib/media/edit";
import { ffmpegBin, ffprobeBin, runCommand, withTempDir } from "@/lib/media/ffmpeg";
import {
  CLIP_HEIGHT,
  CLIP_WIDTH,
  REEL_CROSSFADE_SEC,
  REEL_ENDING_SEC,
  REEL_FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
  VIDEO_MAX_MS,
} from "@/lib/media/limits";

export const VIDEO_PIPELINE = {
  pipelineVersion: "honest-video-v1",
  maxWidth: CLIP_WIDTH,
  maxHeight: CLIP_HEIGHT,
  maxDurationMs: VIDEO_MAX_MS,
  codec: "h264",
  audio: "aac-silent",
  brightness: HONEST_FIX.brightness,
  contrast: HONEST_FIX.contrast,
  saturation: 1,
  beautyFilter: false,
} as const;

export type ProbedVideo = {
  durationMs: number;
  width: number;
  height: number;
  codec: string | null;
};

export type ProcessedVideo = {
  bytes: Buffer;
  poster: Buffer;
  width: number;
  height: number;
  durationMs: number;
  posterWidth: number;
  posterHeight: number;
  params: typeof VIDEO_PIPELINE;
};

type ProbeJson = {
  format?: { duration?: string };
  streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; duration?: string }>;
};

export async function probeVideoFile(filePath: string): Promise<ProbedVideo> {
  const { stdout } = await runCommand(ffprobeBin(), [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);
  const parsed = JSON.parse(stdout) as ProbeJson;
  const stream = parsed.streams?.find((item) => item.codec_type === "video");
  const durationSec = Number(parsed.format?.duration ?? stream?.duration ?? 0);
  if (!stream || !Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error("That file is not a video we can use.");
  }
  return {
    durationMs: Math.round(durationSec * 1000),
    width: stream.width ?? 0,
    height: stream.height ?? 0,
    codec: stream.codec_name ?? null,
  };
}

export async function probeVideoBytes(bytes: Buffer, extension = "mp4"): Promise<ProbedVideo> {
  return withTempDir(async (dir) => {
    const filePath = path.join(dir, `probe.${extension}`);
    await writeFile(filePath, bytes);
    return probeVideoFile(filePath);
  });
}

function clipFilter(): string {
  const brightness = (HONEST_FIX.brightness - 1).toFixed(2);
  return [
    `scale=${CLIP_WIDTH}:${CLIP_HEIGHT}:force_original_aspect_ratio=increase`,
    `crop=${CLIP_WIDTH}:${CLIP_HEIGHT}`,
    "setsar=1",
    `fps=${REEL_FPS}`,
    `eq=brightness=${brightness}:contrast=${HONEST_FIX.contrast}:saturation=1`,
    "format=yuv420p",
  ].join(",");
}

export async function processCaptureVideo(original: Buffer, mimeHint?: string | null): Promise<ProcessedVideo> {
  const extension = mimeHint?.includes("webm") ? "webm" : "mp4";
  return withTempDir(async (dir) => {
    const input = path.join(dir, `input.${extension}`);
    const output = path.join(dir, "clip.mp4");
    const posterPath = path.join(dir, "poster.jpg");
    await writeFile(input, original);
    await probeVideoFile(input);
    await runCommand(ffmpegBin(), [
      "-y",
      "-i",
      input,
      "-t",
      String(VIDEO_MAX_MS / 1000),
      "-vf",
      clipFilter(),
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      output,
    ]);
    const probed = await probeVideoFile(output);
    const seek = Math.min(0.4, Math.max(0, probed.durationMs / 2000 / 1000));
    await runCommand(ffmpegBin(), ["-y", "-ss", seek.toFixed(2), "-i", output, "-frames:v", "1", posterPath]);
    const posterRaw = await readFile(posterPath);
    const poster = await applyHonestFix(posterRaw);
    const bytes = await readFile(output);
    return {
      bytes,
      poster: poster.bytes,
      width: probed.width || CLIP_WIDTH,
      height: probed.height || CLIP_HEIGHT,
      durationMs: probed.durationMs,
      posterWidth: poster.width,
      posterHeight: poster.height,
      params: VIDEO_PIPELINE,
    };
  });
}

export async function composeReelSideBySide(before: Buffer, after: Buffer): Promise<Buffer> {
  const half = REEL_WIDTH / 2;
  const left = await sharp(before).resize(half, REEL_HEIGHT, { fit: "cover", position: "centre" }).jpeg().toBuffer();
  const right = await sharp(after).resize(half, REEL_HEIGHT, { fit: "cover", position: "centre" }).jpeg().toBuffer();
  const label = (text: string) =>
    Buffer.from(
      `<svg width="${half}" height="88" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="rgba(20,12,10,0.55)"/><text x="28" y="56" fill="#ffffff" font-family="Arial, sans-serif" font-size="36" font-weight="700">${text}</text></svg>`,
    );
  return sharp({
    create: { width: REEL_WIDTH, height: REEL_HEIGHT, channels: 3, background: "#1c1614" },
  })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: half, top: 0 },
      { input: label("BEFORE"), left: 0, top: REEL_HEIGHT - 88 },
      { input: label("AFTER"), left: half, top: REEL_HEIGHT - 88 },
    ])
    .jpeg({ quality: 86 })
    .toBuffer();
}

async function normalizeReelClip(inputPath: string, outputPath: string): Promise<void> {
  await runCommand(ffmpegBin(), [
    "-y",
    "-i",
    inputPath,
    "-vf",
    `scale=${REEL_WIDTH}:${REEL_HEIGHT}:force_original_aspect_ratio=increase,crop=${REEL_WIDTH}:${REEL_HEIGHT},setsar=1,fps=${REEL_FPS},format=yuv420p`,
    "-r",
    String(REEL_FPS),
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    outputPath,
  ]);
}

export async function composeTransformationReel(input: {
  beforeVideo: Buffer;
  afterVideo: Buffer;
  beforePoster: Buffer;
  afterPoster: Buffer;
}): Promise<{ bytes: Buffer; durationMs: number; width: number; height: number }> {
  const ending = await composeReelSideBySide(input.beforePoster, input.afterPoster);
  return withTempDir(async (dir) => {
    const beforePath = path.join(dir, "before.mp4");
    const afterPath = path.join(dir, "after.mp4");
    const beforeNorm = path.join(dir, "before-916.mp4");
    const afterNorm = path.join(dir, "after-916.mp4");
    const endingJpg = path.join(dir, "ending.jpg");
    const endingMp4 = path.join(dir, "ending.mp4");
    const crossed = path.join(dir, "crossed.mp4");
    const output = path.join(dir, "reel.mp4");
    await writeFile(beforePath, input.beforeVideo);
    await writeFile(afterPath, input.afterVideo);
    await writeFile(endingJpg, ending);
    await normalizeReelClip(beforePath, beforeNorm);
    await normalizeReelClip(afterPath, afterNorm);
    await runCommand(ffmpegBin(), [
      "-y",
      "-loop",
      "1",
      "-framerate",
      String(REEL_FPS),
      "-t",
      String(REEL_ENDING_SEC),
      "-i",
      endingJpg,
      "-vf",
      `scale=${REEL_WIDTH}:${REEL_HEIGHT},setsar=1,fps=${REEL_FPS},format=yuv420p`,
      "-r",
      String(REEL_FPS),
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      endingMp4,
    ]);
    const before = await probeVideoFile(beforeNorm);
    const after = await probeVideoFile(afterNorm);
    const beforeSec = before.durationMs / 1000;
    const fade = Math.min(REEL_CROSSFADE_SEC, Math.max(0.2, beforeSec / 3), Math.max(0.2, after.durationMs / 3000));
    const offset = Math.max(0.05, beforeSec - fade);
    await runCommand(ffmpegBin(), [
      "-y",
      "-i",
      beforeNorm,
      "-i",
      afterNorm,
      "-filter_complex",
      `[0:v][1:v]xfade=transition=fade:duration=${fade.toFixed(2)}:offset=${offset.toFixed(2)}[v]`,
      "-map",
      "[v]",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-r",
      String(REEL_FPS),
      crossed,
    ]);
    await runCommand(
      ffmpegBin(),
      [
        "-y",
        "-i",
        crossed,
        "-i",
        endingMp4,
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-filter_complex",
        "[0:v][1:v]concat=n=2:v=1:a=0[v]",
        "-map",
        "[v]",
        "-map",
        "2:a",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "23",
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
    return {
      bytes: await readFile(output),
      durationMs: probed.durationMs,
      width: probed.width || REEL_WIDTH,
      height: probed.height || REEL_HEIGHT,
    };
  });
}

export async function makeTestClip(color: string, seconds: number, filePath: string): Promise<void> {
  await runCommand(ffmpegBin(), [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:s=640x800:d=${seconds}`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-t",
    String(seconds),
    filePath,
  ]);
}
