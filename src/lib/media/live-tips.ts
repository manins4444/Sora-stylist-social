export type FrameSample = {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
};

export type LiveTipInput = {
  frame: FrameSample;
  previous?: FrameSample | null;
  ghost?: FrameSample | null;
  matchingBefore: boolean;
};

export const TIP_HOLD_MS = 3500;
export const NATIVE_TIP_MS = 5500;

const TIPS = {
  steady: "Hold steady",
  light: "Face the light",
  dark: "Face the window",
  bright: "Step out of the glare",
  closer: "Move closer",
  back: "Step back",
  line: "Line up with the before shot",
} as const;

function luma(data: Uint8ClampedArray | Uint8Array, index: number): number {
  return 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
}

function meanLuma(frame: FrameSample, x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0;
  let count = 0;
  const left = Math.max(0, Math.floor(x0));
  const top = Math.max(0, Math.floor(y0));
  const right = Math.min(frame.width, Math.ceil(x1));
  const bottom = Math.min(frame.height, Math.ceil(y1));
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      sum += luma(frame.data, (y * frame.width + x) * 4);
      count += 1;
    }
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
      const a = luma(current.data, (y * current.width + x) * 4);
      const b = luma(previous.data, (y * previous.width + x) * 4);
      sum += Math.abs(a - b);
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
  for (let y = 0; y < frame.height; y += 2) {
    samples.push(luma(frame.data, y * frame.width * 4));
    samples.push(luma(frame.data, (y * frame.width + frame.width - 1) * 4));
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
      const value = luma(frame.data, (y * frame.width + x) * 4);
      if (Math.abs(value - background) > 28) subject += 1;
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
      const value = luma(frame.data, (y * frame.width + x) * 4);
      if (Math.abs(value - background) > 28) {
        xSum += x;
        ySum += y;
        count += 1;
      }
    }
  }
  if (!count) return { x: 0.5, y: 0.5 };
  return { x: xSum / count / frame.width, y: ySum / count / frame.height };
}

export function livePhotoTip(input: LiveTipInput): string | null {
  const { frame } = input;
  if (frame.width < 8 || frame.height < 8) return null;
  if (input.previous && motion(frame, input.previous) > 18) return TIPS.steady;

  const overall = meanLuma(frame, 0, 0, frame.width, frame.height);
  const center = meanLuma(frame, frame.width * 0.25, frame.height * 0.18, frame.width * 0.75, frame.height * 0.72);
  if (overall < 48 || center + 18 < overall) return overall < 42 ? TIPS.dark : TIPS.light;
  if (overall > 210) return TIPS.bright;

  if (input.matchingBefore && input.ghost) {
    const gap = motion(frame, input.ghost);
    const here = subjectCenter(frame);
    const there = subjectCenter(input.ghost);
    const shift = Math.hypot(here.x - there.x, here.y - there.y);
    if (gap > 18 || shift > 0.12) return TIPS.line;
  }

  const fill = subjectFill(frame);
  if (fill < 0.22) return TIPS.closer;
  if (fill > 0.82) return TIPS.back;
  return null;
}

export function holdTip(current: string | null, candidate: string | null, shownAt: number, now: number, holdMs = TIP_HOLD_MS): { tip: string | null; shownAt: number } {
  if (candidate === current) return { tip: current, shownAt };
  if (current && now - shownAt < holdMs) return { tip: current, shownAt };
  return { tip: candidate, shownAt: now };
}

export const ROTATING_TIPS = ["Face the window", "Keep the hair in the frame"] as const;

export function rotatingTip(index: number, matchingBefore: boolean): string {
  if (matchingBefore && index % 2 === 1) return "Line up with the before shot";
  return ROTATING_TIPS[index % ROTATING_TIPS.length] ?? "Face the window";
}
