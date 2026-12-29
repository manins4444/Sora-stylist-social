import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chooseCaption, readPhoto, saveAfter, saveBefore, saveConsent, startWalkInCapture } from "@/lib/capture/actions";
import { prisma } from "@/lib/db";
import { ensureDemoData } from "@/lib/demo/ensure";
import { makeTestClip, probeVideoBytes } from "@/lib/media/video";
import type { SessionPayload } from "@/lib/session-token";

const hasDb = Boolean(process.env.DATABASE_URL);
const dirs: string[] = [];

async function photo(color: string): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 80, channels: 3, background: color } }).jpeg().toBuffer();
}

async function video(color: string, seconds = 2): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "sora-flow-"));
  dirs.push(dir);
  const filePath = path.join(dir, "clip.mp4");
  await makeTestClip(color, seconds, filePath);
  return readFile(filePath);
}

async function signaturePng(): Promise<Buffer> {
  const mark = await sharp({ create: { width: 28, height: 8, channels: 3, background: "#111111" } }).png().toBuffer();
  return sharp({ create: { width: 90, height: 40, channels: 3, background: "#ffffff" } })
    .composite([{ input: mark, left: 10, top: 14 }])
    .png()
    .toBuffer();
}

async function sessionFor(staffCode: string): Promise<SessionPayload> {
  const stylist = await prisma.stylist.findFirst({ where: { staffCode } });
  if (!stylist) throw new Error(`Missing staff ${staffCode}`);
  return {
    stylistId: stylist.id,
    tenantId: stylist.tenantId,
    role: stylist.role === "manager" ? "manager" : "stylist",
    name: stylist.displayName,
    staffCode: stylist.staffCode,
  };
}

describe.skipIf(!hasDb)("video before and after flow", () => {
  beforeAll(async () => {
    if (!hasDb) return;
    await ensureDemoData();
  });

  afterAll(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
    await prisma.$disconnect();
  });

  it("stores before and after videos and builds a shareable reel", async () => {
    const session = await sessionFor("test");
    const started = await startWalkInCapture(session, { clientFirstName: "Video", serviceName: "Gloss" });
    const afterBefore = await saveBefore(session, started.appointmentId, await video("0x5c3a32"), "video/mp4");
    expect(afterBefore.step).toBe("consent");
    expect(afterBefore.beforeMediaType).toBe("video");
    expect(afterBefore.beforePosterVersion).toBeTruthy();

    await saveConsent(session, started.appointmentId, { likeness: "face", signaturePng: await signaturePng() });
    const afterAfter = await saveAfter(session, started.appointmentId, await video("0xd8c2a4"), "video/mp4");
    expect(afterAfter.step).toBe("share");
    expect(afterAfter.chosenText).toBeTruthy();
    expect(afterAfter.afterMediaType).toBe("video");
    expect(afterAfter.compositeVersion).toBeTruthy();
    expect(afterAfter.reelVersion).toBeTruthy();
    expect(afterAfter.variants).toHaveLength(3);

    const reel = await readPhoto(session, started.appointmentId, "reel");
    expect(reel?.mimeType).toBe("video/mp4");
    const probed = await probeVideoBytes(reel!.bytes, "mp4");
    expect(probed.codec).toBe("h264");
    expect(probed.width).toBe(1080);
    expect(probed.height).toBe(1920);
    expect(probed.durationMs).toBeGreaterThan(5000);

    const chosen = afterAfter.variants[0];
    if (!chosen) throw new Error("Expected a caption");
    const ready = await chooseCaption(session, started.appointmentId, chosen.id, chosen.text);
    expect(ready.step).toBe("share");
    expect(ready.reelVersion).toBeTruthy();
  }, 60_000);

  it("keeps the photo-only path working and does not create a reel", async () => {
    const session = await sessionFor("test");
    const started = await startWalkInCapture(session);
    await saveBefore(session, started.appointmentId, await photo("#5c3a32"), "image/jpeg");
    await saveConsent(session, started.appointmentId, { likeness: "back_of_head", signaturePng: await signaturePng() });
    const afterAfter = await saveAfter(session, started.appointmentId, await photo("#d8c2a4"), "image/jpeg");
    expect(afterAfter.beforeMediaType).toBe("image");
    expect(afterAfter.afterMediaType).toBe("image");
    expect(afterAfter.compositeVersion).toBeTruthy();
    expect(afterAfter.reelVersion).toBeNull();
    expect(afterAfter.variants).toHaveLength(3);
  }, 30_000);

  it("degrades mixed photo and video to a still side-by-side without a reel", async () => {
    const session = await sessionFor("test");
    const started = await startWalkInCapture(session, { serviceName: "Cut" });
    const before = await saveBefore(session, started.appointmentId, await video("0x334455"), "video/mp4");
    expect(before.beforePosterVersion).toBeTruthy();
    await saveConsent(session, started.appointmentId, { likeness: "face", signaturePng: await signaturePng() });
    const afterAfter = await saveAfter(session, started.appointmentId, await photo("#d8c2a4"), "image/jpeg");
    expect(afterAfter.beforeMediaType).toBe("video");
    expect(afterAfter.afterMediaType).toBe("image");
    expect(afterAfter.compositeVersion).toBeTruthy();
    expect(afterAfter.reelVersion).toBeNull();
    expect(afterAfter.variants).toHaveLength(3);
  }, 30_000);
});
