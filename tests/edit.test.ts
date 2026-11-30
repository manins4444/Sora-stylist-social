import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { applyHonestFix, assertHonestParams, composeSideBySide, editsMatch, HONEST_FIX, signatureHasInk } from "@/lib/media/edit";

async function swatch(color: string): Promise<Buffer> {
  return sharp({ create: { width: 32, height: 48, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
}

describe("honest photo fix", () => {
  it("applies the same deterministic fix to both photos and logs it", async () => {
    const before = await applyHonestFix(await swatch("#5c3a32"));
    const after = await applyHonestFix(await swatch("#d8c2a4"));
    expect(before.params).toEqual(HONEST_FIX);
    expect(editsMatch(before.params, after.params)).toBe(true);
    expect(before.width).toBe(1080);
    expect(before.height).toBe(1350);
    const again = await applyHonestFix(await swatch("#5c3a32"));
    expect(again.bytes.equals(before.bytes)).toBe(true);
    expect(before.bytes.equals(await swatch("#5c3a32"))).toBe(false);
  });

  it("refuses beauty filters and saturation changes", () => {
    expect(() => assertHonestParams({ ...HONEST_FIX, saturation: 1.4 })).toThrow(/Saturation/);
    expect(() => assertHonestParams({ ...HONEST_FIX, beautyFilter: true })).toThrow(/Beauty/);
    expect(() => assertHonestParams({ ...HONEST_FIX, skin_smooth: true })).toThrow(/not allowed/);
  });

  it("builds a side-by-side and can tell a signature from a blank pad", async () => {
    const left = (await applyHonestFix(await swatch("#5c3a32"))).bytes;
    const right = (await applyHonestFix(await swatch("#d8c2a4"))).bytes;
    const composite = await composeSideBySide(left, right);
    const meta = await sharp(composite).metadata();
    expect(meta.width).toBe(2160);
    expect(meta.height).toBe(1350);

    const blank = await sharp({ create: { width: 80, height: 40, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const mark = await sharp({ create: { width: 20, height: 6, channels: 3, background: "#111111" } }).png().toBuffer();
    const signed = await sharp({ create: { width: 80, height: 40, channels: 3, background: "#ffffff" } })
      .composite([{ input: mark, left: 8, top: 12 }])
      .png()
      .toBuffer();
    expect(await signatureHasInk(blank)).toBe(false);
    expect(await signatureHasInk(signed)).toBe(true);
  });
});
