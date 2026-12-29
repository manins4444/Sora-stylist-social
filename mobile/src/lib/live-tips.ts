export type FrameSample = {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
};

const ROTATING = ["Hold steady", "Face the window", "Move closer", "Step back", "Line up the angle"] as const;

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
  const length = Math.min(current.data.length, previous.data.length);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < length; i += 16) {
    sum += Math.abs(luma(current.data, i) - luma(previous.data, i));
    count += 1;
  }
  return count ? sum / count : 0;
}

export function livePhotoTip(frame: FrameSample, previous: FrameSample | null, matchingBefore: boolean): string | null {
  if (previous && motion(frame, previous) > 18) return "Hold steady";
  const light = meanLuma(frame);
  if (light < 42) return "Face the window";
  if (light < 58) return "Face the light";
  if (light > 210) return "Step out of the glare";
  if (matchingBefore && previous && motion(frame, previous) > 8) return "Line up with the before shot";
  return null;
}

export function rotatingTip(index: number, matchingBefore: boolean): string {
  if (matchingBefore && index % 3 === 2) return "Line up with the before shot";
  return ROTATING[index % ROTATING.length] ?? "Hold steady";
}
