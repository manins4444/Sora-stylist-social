import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { chosenOutput, parseLook } from "@/lib/compare/look";
import { composeLook } from "@/lib/media/compose-look";
import { averageMetrics, measurePhoto, photoTips } from "@/lib/media/metrics";
import { notifyDryRun, sendNotice } from "@/lib/notify/send";
import { suggestedTikTokUsername } from "@/lib/social/username";

async function swatch(color: string, width = 80, height = 100): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: color } }).jpeg().toBuffer();
}

describe("stylist look and posting helpers", () => {
  it("defaults to a picture unless both shots are videos", () => {
    const look = parseLook({});
    expect(look.layout).toBe("side");
    expect(chosenOutput(look, false)).toBe("picture");
    expect(chosenOutput(look, true)).toBe("video");
    expect(chosenOutput(parseLook({ output: "picture" }), true)).toBe("picture");
    expect(chosenOutput(parseLook({ output: "video" }), false)).toBe("video");
  });

  it("builds stacked and square pictures", async () => {
    const before = await swatch("#5c3a32");
    const after = await swatch("#d8c2a4");
    const stacked = await composeLook(before, after, { layout: "stacked", shape: "portrait" });
    expect(stacked.width).toBe(1080);
    expect(stacked.height).toBe(1350);
    const square = await composeLook(before, after, { layout: "side", shape: "square" });
    expect(square.height).toBe(1080);
  });

  it("measures photos and writes friendly tips without naming another stylist", async () => {
    const dark = await measurePhoto(await swatch("#111111"));
    const bright = await measurePhoto(await swatch("#eeeeee"));
    expect(dark.brightness).toBeLessThan(bright.brightness);
    const tips = photoTips({ before: dark, after: bright, salon: averageMetrics([bright]) });
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.join(" ")).not.toMatch(/alicia|jordan|priya/i);
  });

  it("suggests a TikTok username and never sends mail in tests", async () => {
    expect(suggestedTikTokUsername("Alicia Vega")).toBe("aliciavegahair");
    const previous = process.env.NOTIFY_DRY_RUN;
    delete process.env.NOTIFY_DRY_RUN;
    expect(notifyDryRun()).toBe(true);
    if (previous === undefined) delete process.env.NOTIFY_DRY_RUN;
    else process.env.NOTIFY_DRY_RUN = previous;
    const result = await sendNotice({
      channel: "email",
      email: "stylist@example.com",
      subject: "Weekly",
      body: "Open your report",
    });
    expect(result.dryRun).toBe(true);
    expect(result.sent).toBe(false);
  });
});
