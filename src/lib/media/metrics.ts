import sharp from "sharp";

export type PhotoMetrics = {
  brightness: number;
  contrast: number;
  sharpness: number;
};

export async function measurePhoto(bytes: Buffer): Promise<PhotoMetrics> {
  const image = sharp(bytes).greyscale().resize(160, 200, { fit: "cover" });
  const stats = await image.stats();
  const channel = stats.channels[0];
  const brightness = (channel?.mean ?? 0) / 255;
  const contrast = (channel?.stdev ?? 0) / 128;
  const { data, info } = await sharp(bytes).greyscale().resize(160, 200, { fit: "cover" }).raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let count = 0;
  for (let y = 1; y < info.height - 1; y += 1) {
    for (let x = 1; x < info.width - 1; x += 1) {
      const i = y * info.width + x;
      const lap = Math.abs(4 * data[i]! - data[i - 1]! - data[i + 1]! - data[i - info.width]! - data[i + info.width]!);
      sum += lap;
      count += 1;
    }
  }
  return {
    brightness: Number(brightness.toFixed(3)),
    contrast: Number(Math.min(1, contrast).toFixed(3)),
    sharpness: Number((count ? sum / count / 255 : 0).toFixed(3)),
  };
}

export type TipInput = {
  before: PhotoMetrics;
  after: PhotoMetrics;
  salon: { brightness: number; sharpness: number; contrast: number } | null;
};

export function photoTips(input: TipInput): string[] {
  const tips: string[] = [];
  const lightGap = Math.abs(input.before.brightness - input.after.brightness);
  if (input.before.brightness < 0.32 || input.after.brightness < 0.32) {
    tips.push("Stand facing the window or the salon lights so the hair is easy to see.");
  }
  if (lightGap > 0.12) {
    tips.push("Use the same light for the before and after shots so the colour change is easy to compare.");
  }
  if (input.salon && input.after.sharpness + 0.02 < input.salon.sharpness) {
    tips.push("Hold the phone steady and tap the hair on the screen so the photo is sharp.");
  } else if (input.after.sharpness < 0.04) {
    tips.push("Hold the phone steady and tap the hair on the screen so the photo is sharp.");
  }
  if (input.salon && input.after.contrast + 0.05 < input.salon.contrast) {
    tips.push("Keep the chair and wall simple so the hair stands out.");
  }
  if (tips.length === 0) {
    tips.push("These shots are clear and even. Keep the same chair, distance, and light next time.");
  }
  return tips.slice(0, 3);
}

export function averageMetrics(rows: PhotoMetrics[]): { brightness: number; sharpness: number; contrast: number } | null {
  if (rows.length === 0) return null;
  const sum = rows.reduce(
    (acc, row) => ({
      brightness: acc.brightness + row.brightness,
      sharpness: acc.sharpness + row.sharpness,
      contrast: acc.contrast + row.contrast,
    }),
    { brightness: 0, sharpness: 0, contrast: 0 },
  );
  return {
    brightness: sum.brightness / rows.length,
    sharpness: sum.sharpness / rows.length,
    contrast: sum.contrast / rows.length,
  };
}
