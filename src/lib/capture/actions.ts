import { randomUUID } from "crypto";
import sharp from "sharp";
import { getCaptionGenerator } from "@/lib/captions";
import { clientNamesToBlock, validateCaption, type CaptionContext } from "@/lib/captions/prompt";
import { parseSettings } from "@/lib/salon";
import { clientRefHmac, decryptString, encryptString, tenantHmacSecret } from "@/lib/crypto";
import { formatSalonTime } from "@/lib/dates";
import { displayFirstName, firstNameExpiry } from "@/lib/privacy";
import {
  isWalkInProvider,
  normalizeWalkInInput,
  walkInTimeLabel,
  WALK_IN_PROVIDER,
  WALK_IN_STATUS,
  type WalkInInput,
} from "@/lib/capture/walk-in";
import {
  deriveStep,
  persistedState,
  privacyEffect,
  RELEASE_VERSION,
  releaseText,
  resolveConsent,
  type Likeness,
} from "@/lib/consent/policy";
import { applyHonestFix, composeSideBySide, editsMatch, HONEST_FIX, signatureHasInk } from "@/lib/media/edit";
import { deleteStoredPhotos, putPhoto, toDbBytes } from "@/lib/media/storage";
import { withTenant, writeAudit, type Tx } from "@/lib/with-tenant";
import type { SessionPayload } from "@/lib/session-token";
import { ActionError, type CaptureView } from "@/lib/capture/types";

const SUCCESS = ["handed_off", "downloaded"];

const detailInclude = {
  service: true,
  stylist: true,
  captureJob: {
    include: {
      media: {
        select: {
          kind: true,
          sha256: true,
          deletedAt: true,
          byteSize: true,
          width: true,
          height: true,
        },
      },
      consents: { select: { event: true, signedAt: true, scopeJson: true } },
      captions: { select: { id: true, style: true, text: true, chosen: true, createdAt: true } },
      posts: { select: { status: true, createdAt: true } },
      edits: { select: { kind: true, paramsJson: true, pipelineVersion: true, createdAt: true } },
    },
  },
} as const;

type Detail = NonNullable<Awaited<ReturnType<typeof loadDetail>>>;

async function loadDetail(tx: Tx, tenantId: string, appointmentId: string, stylistId: string | null) {
  return tx.appointment.findFirst({
    where: {
      id: appointmentId,
      tenantId,
      ...(stylistId ? { stylistId } : {}),
    },
    include: detailInclude,
  });
}

function live(media: { kind: string; sha256: string; deletedAt: Date | null; byteSize: number }[], kind: string) {
  return media.find((item) => item.kind === kind && !item.deletedAt && item.byteSize > 0) ?? null;
}

export function toCaptureView(appointment: Detail): CaptureView {
  const job = appointment.captureJob;
  const media = job?.media ?? [];
  const before = live(media, "before");
  const after = live(media, "after");
  const composite = live(media, "composite");
  const consent = resolveConsent((job?.consents ?? []).map((item) => ({ event: item.event, at: item.signedAt })));
  const success = (job?.posts ?? []).filter((post) => SUCCESS.includes(post.status));
  const shared = success.length > 0;
  const chosen = (job?.captions ?? []).find((caption) => caption.chosen) ?? null;
  const step = deriveStep({
    hasBefore: Boolean(before),
    consent,
    hasAfter: Boolean(after),
    hasChosenCaption: Boolean(chosen),
    shared,
  });
  const effect = privacyEffect(consent, shared);
  const latest = (kind: string) =>
    (job?.edits ?? [])
      .filter((edit) => edit.kind === kind)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  const beforeEdit = latest("before");
  const afterEdit = latest("after");
  const name = appointment.piiRedacted ? null : decryptString(appointment.clientFirstNameEnc);
  const shareStatus = [...(job?.posts ?? [])].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.status ?? null;
  return {
    appointmentId: appointment.id,
    clientFirstName: displayFirstName(name),
    serviceName: appointment.service.name,
    timeLabel: isWalkInProvider(appointment.provider)
      ? walkInTimeLabel(formatSalonTime(appointment.startAt))
      : formatSalonTime(appointment.startAt),
    step,
    consent,
    manualTakedown: effect.manualTakedown,
    honestEdit: Boolean(beforeEdit && afterEdit && editsMatch(beforeEdit.paramsJson, afterEdit.paramsJson)),
    beforeVersion: before?.sha256 ?? null,
    afterVersion: after?.sha256 ?? null,
    compositeVersion: composite?.sha256 ?? null,
    variants: (job?.captions ?? []).map((caption) => ({
      id: caption.id,
      style: caption.style,
      text: caption.text,
      chosen: caption.chosen,
    })),
    chosenText: chosen?.text ?? null,
    shareStatus,
  };
}

async function requireAppointment(session: SessionPayload, appointmentId: string, mutate: boolean) {
  const stylistFilter = session.role === "manager" && !mutate ? null : session.stylistId;
  const appointment = await withTenant(session.tenantId, (tx) => loadDetail(tx, session.tenantId, appointmentId, stylistFilter));
  if (!appointment) throw new ActionError("That appointment is not on your book.", 404);
  if (mutate && appointment.stylistId !== session.stylistId) {
    throw new ActionError("Only the booked stylist can change this visit.", 403);
  }
  if (appointment.status === "cancelled") throw new ActionError("This appointment was cancelled.", 409);
  return appointment;
}

async function ensureJob(tx: Tx, appointment: Detail): Promise<string> {
  if (appointment.captureJob) return appointment.captureJob.id;
  const created = await tx.captureJob.create({
    data: {
      tenantId: appointment.tenantId,
      appointmentId: appointment.id,
      stylistId: appointment.stylistId,
      state: "open",
    },
  });
  return created.id;
}

async function refreshComposite(tx: Tx, tenantId: string, captureJobId: string): Promise<void> {
  const before = await tx.mediaAsset.findFirst({ where: { captureJobId, kind: "before", deletedAt: null } });
  const after = await tx.mediaAsset.findFirst({ where: { captureJobId, kind: "after", deletedAt: null } });
  if (!before || !after || before.byteSize === 0 || after.byteSize === 0) return;
  const bytes = await composeSideBySide(Buffer.from(before.bytes), Buffer.from(after.bytes));
  const meta = await sharp(bytes).metadata();
  await putPhoto(tx, {
    tenantId,
    captureJobId,
    kind: "composite",
    bytes,
    mimeType: "image/jpeg",
    width: meta.width ?? HONEST_FIX.maxWidth * 2,
    height: meta.height ?? HONEST_FIX.maxHeight,
  });
  await tx.edit.create({
    data: {
      tenantId,
      captureJobId,
      kind: "composite",
      pipelineVersion: HONEST_FIX.pipelineVersion,
      paramsJson: { layout: "side-by-side", labels: ["BEFORE", "AFTER"], pipelineVersion: HONEST_FIX.pipelineVersion },
    },
  });
}

async function setState(tx: Tx, captureJobId: string, appointment: Detail): Promise<CaptureView> {
  const fresh = await loadDetail(tx, appointment.tenantId, appointment.id, null);
  if (!fresh) throw new ActionError("That appointment is not on your book.", 404);
  const view = toCaptureView(fresh);
  await tx.captureJob.update({ where: { id: captureJobId }, data: { state: persistedState(view.step) } });
  return view;
}

function contextFromParts(appointment: Detail, settings: ReturnType<typeof parseSettings>): CaptionContext {
  return {
    salonName: "",
    salonVoice: "",
    stylistDisplayName: appointment.stylist.displayName,
    stylistHandle: appointment.stylist.igHandle,
    serviceNames: [appointment.service.name],
    city: "",
    bookingLink: "",
    editDisclosure: settings.editDisclosure,
    hashtagPool: settings.hashtagPool,
    bannedWords: settings.bannedWords,
    language: settings.language,
    emojiAllowed: settings.emojiAllowed,
  };
}

async function contextFor(tx: Tx, appointment: Detail): Promise<CaptionContext> {
  const tenant = await tx.tenant.findFirst({ where: { id: appointment.tenantId } });
  if (!tenant) throw new ActionError("Salon settings are missing.", 500);
  const settings = parseSettings(tenant.settingsJson);
  return {
    ...contextFromParts(appointment, settings),
    salonName: tenant.name,
    salonVoice: tenant.voiceProfile,
    city: tenant.city,
    bookingLink: tenant.bookingUrl,
  };
}

async function writeCaptions(tx: Tx, appointment: Detail, captureJobId: string): Promise<void> {
  const ctx = await contextFor(tx, appointment);
  const clientName = appointment.piiRedacted ? null : decryptString(appointment.clientFirstNameEnc);
  const blockedNames = clientNamesToBlock(clientName, appointment.stylist.displayName);
  const generator = getCaptionGenerator();
  const drafts = await generator.generate(ctx, { blockedNames });
  await tx.caption.deleteMany({ where: { captureJobId } });
  await tx.caption.createMany({
    data: drafts.map((draft) => ({
      tenantId: appointment.tenantId,
      captureJobId,
      style: draft.style,
      text: draft.text,
      model: draft.model,
      promptVersion: draft.promptVersion,
      chosen: false,
    })),
  });
}

async function storeProcessed(tx: Tx, appointment: Detail, captureJobId: string, kind: "before" | "after", original: Buffer) {
  let processed: Awaited<ReturnType<typeof applyHonestFix>>;
  try {
    processed = await applyHonestFix(original);
  } catch {
    throw new ActionError("That file is not a photo we can use.", 400);
  }
  await putPhoto(tx, {
    tenantId: appointment.tenantId,
    captureJobId,
    kind,
    bytes: processed.bytes,
    mimeType: "image/jpeg",
    width: processed.width,
    height: processed.height,
  });
  await tx.edit.create({
    data: {
      tenantId: appointment.tenantId,
      captureJobId,
      kind,
      pipelineVersion: processed.params.pipelineVersion,
      paramsJson: processed.params,
    },
  });
}

export async function getCaptureView(session: SessionPayload, appointmentId: string): Promise<CaptureView> {
  const appointment = await requireAppointment(session, appointmentId, false);
  return toCaptureView(appointment);
}

/**
 * Start a before/after capture with no booked appointment.
 * Persists a walk-in visit so consent, captions, shares, and manager views keep working.
 */
export async function startWalkInCapture(session: SessionPayload, input: WalkInInput = {}): Promise<CaptureView> {
  const normalized = normalizeWalkInInput(input);
  return withTenant(session.tenantId, async (tx) => {
    const stylist = await tx.stylist.findFirst({
      where: { id: session.stylistId, tenantId: session.tenantId, active: true },
    });
    if (!stylist) throw new ActionError("This sign-in is no longer active.", 401);
    const service = await tx.service.upsert({
      where: { tenantId_name: { tenantId: session.tenantId, name: normalized.serviceName } },
      create: { tenantId: session.tenantId, name: normalized.serviceName, isVisual: true, leadMinutes: 15 },
      update: {},
    });
    const now = new Date();
    const externalId = `walkin-${randomUUID()}`;
    const appointment = await tx.appointment.create({
      data: {
        tenantId: session.tenantId,
        locationId: stylist.locationId,
        stylistId: stylist.id,
        serviceId: service.id,
        externalId,
        provider: WALK_IN_PROVIDER,
        startAt: now,
        status: WALK_IN_STATUS,
        clientFirstNameEnc: normalized.clientFirstName ? encryptString(normalized.clientFirstName) : "",
        clientRefHmac: clientRefHmac(tenantHmacSecret(), WALK_IN_PROVIDER, externalId),
        piiExpiresAt: firstNameExpiry(now),
        piiRedacted: false,
      },
    });
    await tx.captureJob.create({
      data: {
        tenantId: session.tenantId,
        appointmentId: appointment.id,
        stylistId: stylist.id,
        state: "open",
      },
    });
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "capture.walk_in",
      entity: "appointment",
      entityId: appointment.id,
      diff: { provider: WALK_IN_PROVIDER, service: normalized.serviceName, named: Boolean(normalized.clientFirstName) },
    });
    const detail = await loadDetail(tx, session.tenantId, appointment.id, stylist.id);
    if (!detail) throw new ActionError("Could not start that capture.", 500);
    return toCaptureView(detail);
  });
}

export async function saveBefore(session: SessionPayload, appointmentId: string, original: Buffer): Promise<CaptureView> {
  if (original.length > 8 * 1024 * 1024) throw new ActionError("That photo is too large. Use one under 8 MB.", 400);
  const appointment = await requireAppointment(session, appointmentId, true);
  const consent = resolveConsent((appointment.captureJob?.consents ?? []).map((item) => ({ event: item.event, at: item.signedAt })));
  if (consent === "declined" || consent === "withdrawn") {
    throw new ActionError("This visit is closed. Photos stay deleted.", 409);
  }
  return withTenant(session.tenantId, async (tx) => {
    const current = await loadDetail(tx, session.tenantId, appointmentId, session.stylistId);
    if (!current) throw new ActionError("That appointment is not on your book.", 404);
    const captureJobId = await ensureJob(tx, current);
    await storeProcessed(tx, current, captureJobId, "before", original);
    await refreshComposite(tx, session.tenantId, captureJobId);
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "photo.before",
      entity: "capture_job",
      entityId: captureJobId,
      diff: { pipeline: HONEST_FIX.pipelineVersion },
    });
    return setState(tx, captureJobId, current);
  });
}

export async function saveConsent(
  session: SessionPayload,
  appointmentId: string,
  input: { likeness: Likeness; signaturePng: Buffer },
): Promise<CaptureView> {
  if (!(await signatureHasInk(input.signaturePng))) {
    throw new ActionError("The signature looks blank. Ask the client to sign.", 400);
  }
  const appointment = await requireAppointment(session, appointmentId, true);
  if (!appointment.captureJob || !live(appointment.captureJob.media, "before")) {
    throw new ActionError("Take the before photo first.", 409);
  }
  const consent = resolveConsent(appointment.captureJob.consents.map((item) => ({ event: item.event, at: item.signedAt })));
  if (consent === "declined" || consent === "withdrawn") throw new ActionError("This visit is closed.", 409);
  return withTenant(session.tenantId, async (tx) => {
    const tenant = await tx.tenant.findFirst({ where: { id: session.tenantId } });
    await tx.consent.create({
      data: {
        tenantId: session.tenantId,
        captureJobId: appointment.captureJob!.id,
        clientRefHmac: appointment.clientRefHmac,
        releaseVersion: RELEASE_VERSION,
        event: "granted",
        signature: toDbBytes(input.signaturePng),
        scopeJson: {
          likeness: input.likeness,
          platforms: ["instagram_stylist"],
          useFirstNameInCaption: false,
          releaseText: releaseText(tenant?.name ?? "Salon Sora"),
        },
      },
    });
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "consent.granted",
      entity: "capture_job",
      entityId: appointment.captureJob!.id,
      diff: { likeness: input.likeness, release: RELEASE_VERSION },
    });
    return setState(tx, appointment.captureJob!.id, appointment);
  });
}

export async function declineConsent(session: SessionPayload, appointmentId: string): Promise<CaptureView> {
  const appointment = await requireAppointment(session, appointmentId, true);
  return withTenant(session.tenantId, async (tx) => {
    const current = await loadDetail(tx, session.tenantId, appointmentId, session.stylistId);
    if (!current) throw new ActionError("That appointment is not on your book.", 404);
    const captureJobId = await ensureJob(tx, current);
    await tx.consent.create({
      data: {
        tenantId: session.tenantId,
        captureJobId,
        clientRefHmac: current.clientRefHmac,
        releaseVersion: RELEASE_VERSION,
        event: "declined",
        scopeJson: { likeness: null, platforms: [], useFirstNameInCaption: false },
      },
    });
    await deleteStoredPhotos(tx, captureJobId, new Date());
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "consent.declined",
      entity: "capture_job",
      entityId: captureJobId,
      diff: { photosDeleted: true },
    });
    return setState(tx, captureJobId, current);
  });
}

export async function withdrawConsent(session: SessionPayload, appointmentId: string): Promise<CaptureView> {
  if (session.role !== "manager") throw new ActionError("Managers only.", 403);
  const appointment = await withTenant(session.tenantId, (tx) => loadDetail(tx, session.tenantId, appointmentId, null));
  if (!appointment?.captureJob) throw new ActionError("No photos on this visit.", 404);
  const shared = appointment.captureJob.posts.some((post) => SUCCESS.includes(post.status));
  return withTenant(session.tenantId, async (tx) => {
    await tx.consent.create({
      data: {
        tenantId: session.tenantId,
        captureJobId: appointment.captureJob!.id,
        clientRefHmac: appointment.clientRefHmac,
        releaseVersion: RELEASE_VERSION,
        event: "withdrawn",
        scopeJson: { manualTakedown: shared },
      },
    });
    await deleteStoredPhotos(tx, appointment.captureJob!.id, new Date());
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "consent.withdrawn",
      entity: "capture_job",
      entityId: appointment.captureJob!.id,
      diff: { photosDeleted: true, manualTakedown: shared },
    });
    return setState(tx, appointment.captureJob!.id, appointment);
  });
}

export async function saveAfter(session: SessionPayload, appointmentId: string, original: Buffer): Promise<CaptureView> {
  if (original.length > 8 * 1024 * 1024) throw new ActionError("That photo is too large. Use one under 8 MB.", 400);
  const appointment = await requireAppointment(session, appointmentId, true);
  const consent = resolveConsent((appointment.captureJob?.consents ?? []).map((item) => ({ event: item.event, at: item.signedAt })));
  if (consent !== "granted") throw new ActionError("The client needs to sign before the after photo.", 409);
  if (!appointment.captureJob || !live(appointment.captureJob.media, "before")) {
    throw new ActionError("Take the before photo first.", 409);
  }
  return withTenant(session.tenantId, async (tx) => {
    const current = await loadDetail(tx, session.tenantId, appointmentId, session.stylistId);
    if (!current?.captureJob) throw new ActionError("Take the before photo first.", 409);
    await storeProcessed(tx, current, current.captureJob.id, "after", original);
    await refreshComposite(tx, session.tenantId, current.captureJob.id);
    await writeCaptions(tx, current, current.captureJob.id);
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "photo.after",
      entity: "capture_job",
      entityId: current.captureJob.id,
      diff: { pipeline: HONEST_FIX.pipelineVersion },
    });
    return setState(tx, current.captureJob.id, current);
  });
}

export async function chooseCaption(session: SessionPayload, appointmentId: string, captionId: string, text: string): Promise<CaptureView> {
  const appointment = await requireAppointment(session, appointmentId, true);
  if (!appointment.captureJob) throw new ActionError("Take the photos first.", 409);
  const consent = resolveConsent(appointment.captureJob.consents.map((item) => ({ event: item.event, at: item.signedAt })));
  if (privacyEffect(consent, false).shareAllowed === false) {
    throw new ActionError("A signed consent is required before a caption can be used.", 409);
  }
  return withTenant(session.tenantId, async (tx) => {
    const current = await loadDetail(tx, session.tenantId, appointmentId, session.stylistId);
    if (!current?.captureJob) throw new ActionError("Take the photos first.", 409);
    const caption = await tx.caption.findFirst({ where: { id: captionId, captureJobId: current.captureJob.id, tenantId: session.tenantId } });
    if (!caption) throw new ActionError("Pick one of the captions.", 404);
    const ctx = await contextFor(tx, current);
    const clientName = current.piiRedacted ? null : decryptString(current.clientFirstNameEnc);
    const check = validateCaption(text, ctx, clientNamesToBlock(clientName, current.stylist.displayName));
    if (!check.ok) throw new ActionError(check.errors[0] ?? "That caption needs a change.", 400);
    await tx.caption.updateMany({ where: { captureJobId: current.captureJob.id }, data: { chosen: false } });
    await tx.caption.update({ where: { id: caption.id }, data: { chosen: true, text } });
    return setState(tx, current.captureJob.id, current);
  });
}

export async function recordShare(
  session: SessionPayload,
  appointmentId: string,
  outcome: "handed_off" | "downloaded" | "cancelled",
): Promise<CaptureView> {
  const appointment = await requireAppointment(session, appointmentId, true);
  if (!appointment.captureJob) throw new ActionError("Take the photos first.", 409);
  const consent = resolveConsent(appointment.captureJob.consents.map((item) => ({ event: item.event, at: item.signedAt })));
  const gate = privacyEffect(consent, false);
  if (!gate.shareAllowed) {
    throw new ActionError(
      consent === "none" ? "A signed client consent is required before anything can be shared." : "These photos cannot be shared.",
      403,
    );
  }
  const chosen = appointment.captureJob.captions.find((caption) => caption.chosen);
  if (!chosen) throw new ActionError("Pick a caption first.", 409);
  if (!live(appointment.captureJob.media, "before") || !live(appointment.captureJob.media, "after")) {
    throw new ActionError("Before and after photos are both required.", 409);
  }
  return withTenant(session.tenantId, async (tx) => {
    await tx.post.create({
      data: {
        tenantId: session.tenantId,
        captureJobId: appointment.captureJob!.id,
        stylistId: session.stylistId,
        captionId: chosen.id,
        captionText: chosen.text,
        channel: "instagram_share_sheet",
        status: outcome,
      },
    });
    await writeAudit(tx, {
      tenantId: session.tenantId,
      actorId: session.stylistId,
      action: "share.log",
      entity: "post",
      entityId: appointment.captureJob!.id,
      diff: { outcome, channel: "instagram_share_sheet" },
    });
    return setState(tx, appointment.captureJob!.id, appointment);
  });
}

export async function readPhoto(
  session: SessionPayload,
  appointmentId: string,
  kind: "before" | "after" | "composite" | "signature",
): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const stylistFilter = session.role === "manager" ? null : session.stylistId;
  return withTenant(session.tenantId, async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: { id: appointmentId, tenantId: session.tenantId, ...(stylistFilter ? { stylistId: stylistFilter } : {}) },
      select: { captureJob: { select: { id: true } } },
    });
    if (!appointment?.captureJob) return null;
    if (kind === "signature") {
      const granted = await tx.consent.findFirst({
        where: { captureJobId: appointment.captureJob.id, tenantId: session.tenantId, event: "granted" },
        orderBy: { signedAt: "desc" },
      });
      if (!granted?.signature) return null;
      return { bytes: Buffer.from(granted.signature), mimeType: "image/png" };
    }
    const photo = await tx.mediaAsset.findFirst({
      where: { captureJobId: appointment.captureJob.id, tenantId: session.tenantId, kind, deletedAt: null },
    });
    if (!photo || photo.byteSize === 0) return null;
    return { bytes: Buffer.from(photo.bytes), mimeType: photo.mimeType };
  });
}

export function decodeSignature(dataUrl: string): Buffer {
  const match = /^data:image\/png;base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match?.[1]) throw new ActionError("Sign with a finger or a mouse.", 400);
  const bytes = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (bytes.length < 32 || bytes.length > 200_000) throw new ActionError("Sign with a finger or a mouse.", 400);
  return bytes;
}
