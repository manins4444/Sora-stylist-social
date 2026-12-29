import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  chooseCaption,
  recordShare,
  saveAfter,
  saveBefore,
  saveConsent,
  startWalkInCapture,
} from "@/lib/capture/actions";
import { WALK_IN_PROVIDER } from "@/lib/capture/walk-in";
import { prisma } from "@/lib/db";
import { ensureDemoData } from "@/lib/demo/ensure";
import type { SessionPayload } from "@/lib/session-token";
import { withTenant } from "@/lib/with-tenant";

const hasDb = Boolean(process.env.DATABASE_URL);

async function photo(color: string): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 80, channels: 3, background: color } }).jpeg().toBuffer();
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

async function completeWalkIn(session: SessionPayload, input?: { clientFirstName?: string; serviceName?: string }) {
  const started = await startWalkInCapture(session, input ?? {});
  expect(started.step).toBe("before");
  expect(started.appointmentId).toBeTruthy();

  const afterBefore = await saveBefore(session, started.appointmentId, await photo("#5c3a32"));
  expect(afterBefore.step).toBe("consent");
  expect(afterBefore.beforeVersion).toBeTruthy();

  const afterConsent = await saveConsent(session, started.appointmentId, {
    likeness: "face",
    signaturePng: await signaturePng(),
  });
  expect(afterConsent.step).toBe("after");
  expect(afterConsent.consent).toBe("granted");

  const afterAfter = await saveAfter(session, started.appointmentId, await photo("#d8c2a4"));
  expect(afterAfter.step).toBe("share");
  expect(afterAfter.afterVersion).toBeTruthy();
  expect(afterAfter.compositeVersion).toBeTruthy();
  expect(afterAfter.variants).toHaveLength(3);
  expect(afterAfter.chosenText).toBeTruthy();

  const chosen = afterAfter.variants[1] ?? afterAfter.variants[0];
  if (!chosen) throw new Error("Expected a caption");
  const afterCaption = await chooseCaption(session, started.appointmentId, chosen.id, chosen.text);
  expect(afterCaption.step).toBe("share");
  expect(afterCaption.chosenText).toBe(chosen.text);

  const shared = await recordShare(session, started.appointmentId, "downloaded");
  expect(shared.step).toBe("shared");
  expect(shared.shareStatus).toBe("downloaded");
  return shared;
}

describe.skipIf(!hasDb)("walk-in capture flow", () => {
  beforeAll(async () => {
    if (!hasDb) return;
    await ensureDemoData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("lets a stylist with no appointments finish before, after, consent, captions, and share", async () => {
    const session = await sessionFor("test");
    const booked = await prisma.appointment.count({
      where: { stylistId: session.stylistId, provider: { not: WALK_IN_PROVIDER } },
    });
    expect(booked).toBe(0);

    const shared = await completeWalkIn(session);
    expect(shared.clientFirstName).toBe("Client");
    expect(shared.serviceName).toBe("Walk-in");
    expect(shared.timeLabel.startsWith("Walk-in")).toBe(true);

    const appointment = await withTenant(session.tenantId, (tx) =>
      tx.appointment.findFirst({
        where: { id: shared.appointmentId, tenantId: session.tenantId },
        include: { captureJob: { include: { posts: true, consents: true, captions: true } }, promptDispatch: true },
      }),
    );
    expect(appointment?.provider).toBe(WALK_IN_PROVIDER);
    expect(appointment?.promptDispatch).toBeNull();
    expect(appointment?.captureJob?.consents.some((row) => row.event === "granted")).toBe(true);
    expect(appointment?.captureJob?.captions).toHaveLength(3);
    expect(appointment?.captureJob?.posts.some((post) => post.status === "downloaded")).toBe(true);
  });

  it("keeps an optional first name and service on the walk-in visit", async () => {
    const session = await sessionFor("test");
    const started = await startWalkInCapture(session, { clientFirstName: "Riley Quinn", serviceName: "Gloss" });
    expect(started.clientFirstName).toBe("Riley");
    expect(started.serviceName).toBe("Gloss");
    expect(started.step).toBe("before");
  });

  it("lets a manager start and finish a walk-in capture", async () => {
    const session = await sessionFor("mani");
    const shared = await completeWalkIn(session, { clientFirstName: "Sam", serviceName: "Haircut" });
    expect(shared.clientFirstName).toBe("Sam");
    expect(shared.serviceName).toBe("Haircut");
    expect(shared.step).toBe("shared");
  });
});
