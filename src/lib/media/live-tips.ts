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

function edgeEnergy(frame: FrameSample, x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0;
  let count = 0;
  const left = Math.max(1, Math.floor(x0));
  const top = Math.max(1, Math.floor(y0));
  const right = Math.min(frame.width - 1, Math.ceil(x1));
  const bottom = Math.min(frame.height - 1, Math.ceil(y1));
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const i = (y * frame.width + x) * 4;
      const here = luma(frame.data, i);
      const rightPx = luma(frame.data, i + 4);
      const downPx = luma(frame.data, i + frame.width * 4);
      sum += Math.abs(here - rightPx) + Math.abs(here - downPx);
      count += 1;
    }
  }
  return count ? sum / count : 0;
}

export function livePhotoTip(input: LiveTipInput): string | null {
  const { frame } = input;
  if (frame.width < 8 || frame.height < 8) return null;
  if (input.previous && motion(frame, input.previous) > 18) return TIPS.steady;

  const overall = meanLuma(frame, 0, 0, frame.width, frame.height);
  const center = meanLuma(frame, frame.width * 0.25, frame.height * 0.18, frame.width * 0.75, frame.height * 0.72);
  if (overall < 48 || center + 18 < overall) return overall < 42 ? TIPS.dark : TIPS.light;
  if (overall > 210) return TIPS.bright;

  const centerEdges = edgeEnergy(frame, frame.width * 0.28, frame.height * 0.2, frame.width * 0.72, frame.height * 0.7);
  const outerEdges =
    (edgeEnergy(frame, 0, 0, frame.width, frame.height * 0.16) + edgeEnergy(frame, 0, frame.height * 0.84, frame.width, frame.height)) / 2;
  if (centerEdges < 6 && outerEdges < 8) return TIPS.closer;
  if (centerEdges > 28 && outerEdges > 22) return TIPS.back;

  if (input.matchingBefore && input.ghost) {
    const gap = motion(frame, input.ghost);
    if (gap > 22) return TIPS.line;
  }
  return null;
}

export const ROTATING_TIPS = ["Hold steady", "Face the window", "Move closer", "Step back", "Line up the angle"] as const;

export function rotatingTip(index: number, matchingBefore: boolean): string {
  if (matchingBefore && index % 3 === 2) return "Line up with the before shot";
  return ROTATING_TIPS[index % ROTATING_TIPS.length] ?? "Hold steady";
}
