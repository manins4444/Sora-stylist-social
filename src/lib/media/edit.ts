import sharp from "sharp";

export const HONEST_FIX = {
  pipelineVersion: "honest-v1",
  maxWidth: 1080,
  maxHeight: 1350,
  fit: "cover",
  position: "centre",
  brightness: 1.04,
  contrast: 1.06,
  saturation: 1,
  jpegQuality: 86,
  beautyFilter: false,
  operations: ["auto-orient", "center-crop-4:5", "brightness", "contrast"],
} as const;

const FORBIDDEN_KEYS = ["skin_smooth", "face_reshape", "hair_recolor", "spot_heal", "liquify", "blur_face", "beauty"];

export function assertHonestParams(params: unknown): void {
  if (!params || typeof params !== "object") throw new Error("Missing edit parameters.");
  const record = params as Record<string, unknown>;
  if (record.pipelineVersion !== HONEST_FIX.pipelineVersion) throw new Error("Unknown edit pipeline.");
  if (record.saturation !== 1) throw new Error("Saturation changes are not allowed.");
  if (record.beautyFilter) throw new Error("Beauty filters are not allowed.");
  for (const key of FORBIDDEN_KEYS) {
    if (record[key]) throw new Error("That edit is not allowed.");
  }
}

export function editsMatch(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function applyHonestFix(input: Buffer): Promise<{
  bytes: Buffer;
  width: number;
  height: number;
  params: typeof HONEST_FIX;
}> {
  assertHonestParams(HONEST_FIX);
  const contrast = HONEST_FIX.contrast;
  const bytes = await sharp(input, { failOn: "none", animated: false })
    .rotate()
    .resize(HONEST_FIX.maxWidth, HONEST_FIX.maxHeight, { fit: "cover", position: "centre" })
    .modulate({ brightness: HONEST_FIX.brightness, saturation: HONEST_FIX.saturation })
    .linear(contrast, 128 * (1 - contrast))
    .jpeg({ quality: HONEST_FIX.jpegQuality })
    .toBuffer();
  const meta = await sharp(bytes).metadata();
  return {
    bytes,
    width: meta.width ?? HONEST_FIX.maxWidth,
    height: meta.height ?? HONEST_FIX.maxHeight,
    params: HONEST_FIX,
  };
}

export async function composeSideBySide(before: Buffer, after: Buffer): Promise<Buffer> {
  const width = HONEST_FIX.maxWidth;
  const height = HONEST_FIX.maxHeight;
  const left = await sharp(before).resize(width, height, { fit: "cover" }).jpeg().toBuffer();
  const right = await sharp(after).resize(width, height, { fit: "cover" }).jpeg().toBuffer();
  const label = (text: string) =>
    Buffer.from(
      `<svg width="${width}" height="72" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="rgba(20,12,10,0.55)"/><text x="28" y="46" fill="#ffffff" font-family="Arial, sans-serif" font-size="32" font-weight="700">${text}</text></svg>`,
    );
  return sharp({
    create: { width: width * 2, height, channels: 3, background: "#ffffff" },
  })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: width, top: 0 },
      { input: label("BEFORE"), left: 0, top: height - 72 },
      { input: label("AFTER"), left: width, top: height - 72 },
    ])
    .jpeg({ quality: 86 })
    .toBuffer();
}

export async function signatureHasInk(bytes: Buffer): Promise<boolean> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let ink = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const red = data[i] ?? 255;
    const green = data[i + 1] ?? 255;
    const blue = data[i + 2] ?? 255;
    if (red < 220 || green < 220 || blue < 220) ink += 1;
    if (ink > 30) return true;
  }
  return false;
}
