import sharp from "sharp";
import { parseLook, shapeSize, type Look } from "@/lib/compare/look";

function labelSvg(text: string, width: number, height: number, style: Look["labelStyle"]): Buffer {
  const safe = text.replace(/[<>&]/g, "");
  const fill = style === "bubble" ? "rgba(255,255,255,0.88)" : style === "strong" ? "rgba(20,12,10,0.82)" : "rgba(20,12,10,0.55)";
  const color = style === "bubble" ? "#1c1614" : "#ffffff";
  const size = style === "modern" ? 28 : style === "strong" ? 36 : 32;
  const radius = style === "bubble" ? 18 : 0;
  return Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="${Math.max(0, width - 16)}" height="${Math.max(0, height - 16)}" rx="${radius}" fill="${fill}"/><text x="28" y="${Math.round(height * 0.64)}" fill="${color}" font-family="Arial, sans-serif" font-size="${size}" font-weight="700">${safe}</text></svg>`,
  );
}

function watermarkSvg(text: string, width: number): Buffer {
  const safe = text.replace(/[<>&]/g, "").slice(0, 32);
  return Buffer.from(
    `<svg width="${width}" height="48" xmlns="http://www.w3.org/2000/svg"><text x="${width - 16}" y="32" text-anchor="end" fill="rgba(255,255,255,0.86)" font-family="Arial, sans-serif" font-size="22" font-weight="700">${safe}</text></svg>`,
  );
}

async function fitPhoto(
  input: Buffer,
  width: number,
  height: number,
  look: Look,
  side: "before" | "after",
): Promise<Buffer> {
  const zoom = (side === "before" ? look.zoomBefore : look.zoomAfter) / 100;
  const offsetX = side === "before" ? look.offsetBeforeX : look.offsetAfterX;
  const offsetY = side === "before" ? look.offsetBeforeY : look.offsetAfterY;
  const brightness = side === "before" ? look.enhanceBefore : look.enhanceAfter;
  const source = brightness === 1 ? input : await sharp(input).modulate({ brightness, saturation: 1 }).jpeg().toBuffer();
  const scaledW = Math.max(width, Math.round(width * zoom));
  const scaledH = Math.max(height, Math.round(height * zoom));
  if (look.background === "blur" || zoom < 1) {
    const canvasColor = look.backgroundColor;
    const base =
      look.background === "blur"
        ? await sharp(source).resize(width, height, { fit: "cover" }).blur(18).jpeg().toBuffer()
        : await sharp({ create: { width, height, channels: 3, background: canvasColor } }).jpeg().toBuffer();
    const fitted = await sharp(source)
      .resize(Math.round(width * Math.min(zoom, 1) || width), Math.round(height * Math.min(zoom, 1) || height), { fit: "inside" })
      .jpeg()
      .toBuffer();
    const meta = await sharp(fitted).metadata();
    const left = Math.max(0, Math.min(width - (meta.width ?? width), Math.round((width - (meta.width ?? width)) / 2 + (offsetX / 100) * width)));
    const top = Math.max(0, Math.min(height - (meta.height ?? height), Math.round((height - (meta.height ?? height)) / 2 + (offsetY / 100) * height)));
    return sharp(base).composite([{ input: fitted, left, top }]).jpeg({ quality: 86 }).toBuffer();
  }
  const resized = await sharp(source).resize(scaledW, scaledH, { fit: "cover", position: "centre" }).jpeg().toBuffer();
  const left = Math.max(0, Math.min(scaledW - width, Math.round((scaledW - width) / 2 - (offsetX / 100) * width)));
  const top = Math.max(0, Math.min(scaledH - height, Math.round((scaledH - height) / 2 - (offsetY / 100) * height)));
  return sharp(resized).extract({ left, top, width, height }).jpeg({ quality: 86 }).toBuffer();
}

export async function composeLook(
  beforeInput: Buffer,
  afterInput: Buffer,
  lookInput: unknown = {},
  watermarkText = "",
): Promise<{ bytes: Buffer; width: number; height: number; look: Look }> {
  const look = parseLook(lookInput);
  const before = look.swapped ? afterInput : beforeInput;
  const after = look.swapped ? beforeInput : afterInput;
  const beforeLabel = look.swapped ? look.afterLabel : look.beforeLabel;
  const afterLabel = look.swapped ? look.beforeLabel : look.afterLabel;
  const canvas = shapeSize(look.shape, look.quality);
  const divider = look.divider === "none" ? 0 : look.divider === "thick" ? 16 : 6;
  let width = canvas.width;
  let height = canvas.height;
  const layers: { input: Buffer; left: number; top: number }[] = [];
  const labelH = Math.max(56, Math.round(height * 0.06));
  const labelTop = look.labelPosition === "top" ? 0 : undefined;

  if (look.layout === "stacked") {
    const paneH = Math.floor((height - divider) / 2);
    const top = await fitPhoto(before, width, paneH, look, look.swapped ? "after" : "before");
    const bottom = await fitPhoto(after, width, paneH, look, look.swapped ? "before" : "after");
    layers.push({ input: top, left: 0, top: 0 }, { input: bottom, left: 0, top: paneH + divider });
    if (look.labels) {
      const firstTop = labelTop ?? paneH - labelH;
      const secondTop = labelTop ?? height - labelH;
      layers.push(
        { input: labelSvg(beforeLabel, width, labelH, look.labelStyle), left: 0, top: firstTop },
        { input: labelSvg(afterLabel, width, labelH, look.labelStyle), left: 0, top: secondTop },
      );
    }
  } else if (look.layout === "split") {
    const leftPhoto = await fitPhoto(before, width, height, look, look.swapped ? "after" : "before");
    const rightPhoto = await fitPhoto(after, width, height, look, look.swapped ? "before" : "after");
    const cut = Math.round((width * look.split) / 100);
    const leftHalf = await sharp(leftPhoto).extract({ left: 0, top: 0, width: cut, height }).jpeg().toBuffer();
    const rightHalf = await sharp(rightPhoto).extract({ left: cut, top: 0, width: width - cut, height }).jpeg().toBuffer();
    layers.push({ input: leftHalf, left: 0, top: 0 }, { input: rightHalf, left: cut, top: 0 });
    if (look.labels) {
      const top = labelTop ?? height - labelH;
      layers.push(
        { input: labelSvg(beforeLabel, cut, labelH, look.labelStyle), left: 0, top },
        { input: labelSvg(afterLabel, width - cut, labelH, look.labelStyle), left: cut, top },
      );
    }
  } else {
    const paneW = Math.floor((width - divider) / 2);
    width = paneW * 2 + divider;
    const left = await fitPhoto(before, paneW, height, look, look.swapped ? "after" : "before");
    const right = await fitPhoto(after, paneW, height, look, look.swapped ? "before" : "after");
    layers.push({ input: left, left: 0, top: 0 }, { input: right, left: paneW + divider, top: 0 });
    if (look.labels) {
      const top = labelTop ?? height - labelH;
      layers.push(
        { input: labelSvg(beforeLabel, paneW, labelH, look.labelStyle), left: 0, top },
        { input: labelSvg(afterLabel, paneW, labelH, look.labelStyle), left: paneW + divider, top },
      );
    }
  }

  if (look.watermark && watermarkText.trim()) {
    layers.push({ input: watermarkSvg(watermarkText, width), left: 0, top: 12 });
  }

  const bytes = await sharp({
    create: { width, height, channels: 3, background: look.dividerColor },
  })
    .composite(layers)
    .jpeg({ quality: look.quality === "high" ? 92 : 86 })
    .toBuffer();
  return { bytes, width, height, look };
}
