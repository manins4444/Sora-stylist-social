export type FrameSample = {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
};

export const TIP_HOLD_MS = 3500;
export const NATIVE_TIP_MS = 5500;

function luma(data: Uint8ClampedArray | Uint8Array, index: number): number {
  return 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
}

function meanLuma(frame: FrameSample): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < frame.data.length; i += 16) {
    sum += luma(frame.data, i);
    count += 1;
  }
  return count ? sum / count : 0;
}

function motion(current: FrameSample, previous: FrameSample): number {
  const width = Math.min(current.width, previous.width);
  const height = Math.min(current.height, previous.height);
  let sum = 0;
  let count = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      sum += Math.abs(luma(current.data, (y * current.width + x) * 4) - luma(previous.data, (y * previous.width + x) * 4));
      count += 1;
    }
  }
  return count ? sum / count : 0;
}

function borderLuma(frame: FrameSample): number {
  const samples: number[] = [];
  for (let x = 0; x < frame.width; x += 2) {
    samples.push(luma(frame.data, x * 4));
    samples.push(luma(frame.data, ((frame.height - 1) * frame.width + x) * 4));
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)] ?? 0;
}

export function subjectFill(frame: FrameSample): number {
  const background = borderLuma(frame);
  let subject = 0;
  let count = 0;
  for (let y = 0; y < frame.height; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      if (Math.abs(luma(frame.data, (y * frame.width + x) * 4) - background) > 28) subject += 1;
      count += 1;
    }
  }
  return count ? subject / count : 0;
}

function subjectCenter(frame: FrameSample): { x: number; y: number } {
  const background = borderLuma(frame);
  let xSum = 0;
  let ySum = 0;
  let count = 0;
  for (let y = 0; y < frame.height; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      if (Math.abs(luma(frame.data, (y * frame.width + x) * 4) - background) > 28) {
        xSum += x;
        ySum += y;
        count += 1;
      }
    }
  }
  if (!count) return { x: 0.5, y: 0.5 };
  return { x: xSum / count / frame.width, y: ySum / count / frame.height };
}

export function livePhotoTip(frame: FrameSample, previous: FrameSample | null, matchingBefore: boolean, ghost: FrameSample | null = null): string | null {
  if (previous && motion(frame, previous) > 18) return "Hold steady";
  const light = meanLuma(frame);
  if (light < 42) return "Face the window";
  if (light < 58) return "Face the light";
  if (light > 210) return "Step out of the glare";
  if (matchingBefore && ghost) {
    const here = subjectCenter(frame);
    const there = subjectCenter(ghost);
    if (motion(frame, ghost) > 18 || Math.hypot(here.x - there.x, here.y - there.y) > 0.12) return "Line up with the before shot";
  }
  const fill = subjectFill(frame);
  if (fill < 0.22) return "Move closer";
  if (fill > 0.82) return "Step back";
  return null;
}

export function holdTip(current: string | null, candidate: string | null, shownAt: number, now: number, holdMs = TIP_HOLD_MS): { tip: string | null; shownAt: number } {
  if (candidate === current) return { tip: current, shownAt };
  if (current && now - shownAt < holdMs) return { tip: current, shownAt };
  return { tip: candidate, shownAt: now };
}

const ROTATING = ["Face the window", "Keep the hair in the frame"] as const;

export function rotatingTip(index: number, matchingBefore: boolean): string {
  if (matchingBefore && index % 2 === 1) return "Line up with the before shot";
  return ROTATING[index % ROTATING.length] ?? "Face the window";
}

export function motionIsUnsteady(samples: { x: number; y: number; z: number }[]): boolean {
  if (samples.length < 4) return false;
  let sum = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1]!;
    const next = samples[i]!;
    sum += Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) + Math.abs(next.z - prev.z);
  }
  return sum / (samples.length - 1) > 0.18;
}
