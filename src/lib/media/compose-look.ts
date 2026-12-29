import sharp from "sharp";
import { parseLook, shapeSize, type Look } from "@/lib/compare/look";

function labelSvg(text: string, width: number, height: number): Buffer {
  const safe = text.replace(/[<>&]/g, "");
  return Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="rgba(20,12,10,0.55)"/><text x="28" y="${Math.round(height * 0.64)}" fill="#ffffff" font-family="Arial, sans-serif" font-size="32" font-weight="700">${safe}</text></svg>`,
  );
}

async function fitPhoto(input: Buffer, width: number, height: number, background: Look["background"]): Promise<Buffer> {
  if (background === "blur") {
    const blurred = await sharp(input).resize(width, height, { fit: "cover" }).blur(18).jpeg().toBuffer();
    const fitted = await sharp(input).resize(width, height, { fit: "inside" }).jpeg().toBuffer();
    const meta = await sharp(fitted).metadata();
    const left = Math.max(0, Math.round((width - (meta.width ?? width)) / 2));
    const top = Math.max(0, Math.round((height - (meta.height ?? height)) / 2));
    return sharp(blurred).composite([{ input: fitted, left, top }]).jpeg({ quality: 86 }).toBuffer();
  }
  return sharp(input).resize(width, height, { fit: "cover", position: "centre" }).jpeg({ quality: 86 }).toBuffer();
}

export async function composeLook(before: Buffer, after: Buffer, lookInput: unknown = {}): Promise<{ bytes: Buffer; width: number; height: number; look: Look }> {
  const look = parseLook(lookInput);
  const canvas = shapeSize(look.shape);
  const divider = look.divider === "none" ? 0 : look.divider === "thick" ? 16 : 6;
  let width = canvas.width;
  let height = canvas.height;
  const layers: { input: Buffer; left: number; top: number }[] = [];

  if (look.layout === "stacked") {
    const paneH = Math.floor((height - divider) / 2);
    const top = await fitPhoto(before, width, paneH, look.background);
    const bottom = await fitPhoto(after, width, paneH, look.background);
    layers.push({ input: top, left: 0, top: 0 }, { input: bottom, left: 0, top: paneH + divider });
    if (look.labels) {
      layers.push(
        { input: labelSvg(look.beforeLabel, width, 72), left: 0, top: paneH - 72 },
        { input: labelSvg(look.afterLabel, width, 72), left: 0, top: height - 72 },
      );
    }
  } else if (look.layout === "split") {
    const left = await fitPhoto(before, width, height, look.background);
    const right = await fitPhoto(after, width, height, look.background);
    const half = Math.floor(width / 2);
    const leftHalf = await sharp(left).extract({ left: 0, top: 0, width: half, height }).jpeg().toBuffer();
    const rightHalf = await sharp(right).extract({ left: width - half, top: 0, width: half, height }).jpeg().toBuffer();
    layers.push({ input: leftHalf, left: 0, top: 0 }, { input: rightHalf, left: half, top: 0 });
    if (look.labels) {
      layers.push(
        { input: labelSvg(look.beforeLabel, half, 72), left: 0, top: height - 72 },
        { input: labelSvg(look.afterLabel, half, 72), left: half, top: height - 72 },
      );
    }
  } else {
    const paneW = Math.floor((width - divider) / 2);
    width = paneW * 2 + divider;
    const left = await fitPhoto(before, paneW, height, look.background);
    const right = await fitPhoto(after, paneW, height, look.background);
    layers.push({ input: left, left: 0, top: 0 }, { input: right, left: paneW + divider, top: 0 });
    if (look.labels) {
      layers.push(
        { input: labelSvg(look.beforeLabel, paneW, 72), left: 0, top: height - 72 },
        { input: labelSvg(look.afterLabel, paneW, 72), left: paneW + divider, top: height - 72 },
      );
    }
  }

  const bytes = await sharp({
    create: { width, height, channels: 3, background: "#1c1614" },
  })
    .composite(layers)
    .jpeg({ quality: 86 })
    .toBuffer();
  return { bytes, width, height, look };
}
