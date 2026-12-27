import { createHash } from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

export type PhotoKind = "before" | "after" | "composite" | "before_poster" | "after_poster" | "reel";
export type MediaType = "image" | "video";

export type StoredPhoto = {
  storageKey: string;
  sha256: string;
  byteSize: number;
  mimeType: string;
  width: number;
  height: number;
};

export type PhotoPut = {
  tenantId: string;
  captureJobId: string;
  kind: PhotoKind;
  bytes: Buffer;
  mimeType: string;
  mediaType?: MediaType;
  durationMs?: number | null;
  width: number;
  height: number;
};

type Tx = Prisma.TransactionClient;

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function toDbBytes(input: Buffer): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy;
}

export interface PhotoStorage {
  put(input: PhotoPut): Promise<StoredPhoto>;
  get(tenantId: string, captureJobId: string, kind: PhotoKind): Promise<{ bytes: Buffer; mimeType: string } | null>;
  deleteAll(tenantId: string, captureJobId: string): Promise<void>;
}

export async function putPhoto(tx: Tx, input: PhotoPut): Promise<StoredPhoto> {
  const digest = sha256(input.bytes);
  const saved = await tx.mediaAsset.upsert({
    where: { captureJobId_kind: { captureJobId: input.captureJobId, kind: input.kind } },
    create: {
      tenantId: input.tenantId,
      captureJobId: input.captureJobId,
      kind: input.kind,
      bytes: toDbBytes(input.bytes),
      sha256: digest,
      width: input.width,
      height: input.height,
      mimeType: input.mimeType,
      mediaType: input.mediaType ?? (input.mimeType.startsWith("video/") ? "video" : "image"),
      durationMs: input.durationMs ?? null,
      byteSize: input.bytes.length,
      deletedAt: null,
    },
    update: {
      bytes: toDbBytes(input.bytes),
      sha256: digest,
      width: input.width,
      height: input.height,
      mimeType: input.mimeType,
      mediaType: input.mediaType ?? (input.mimeType.startsWith("video/") ? "video" : "image"),
      durationMs: input.durationMs ?? null,
      byteSize: input.bytes.length,
      deletedAt: null,
    },
  });
  return {
    storageKey: `${saved.captureJobId}/${saved.kind}`,
    sha256: saved.sha256,
    byteSize: saved.byteSize,
    mimeType: saved.mimeType,
    width: saved.width,
    height: saved.height,
  };
}

export async function deleteStoredPhotos(tx: Tx, captureJobId: string, at: Date): Promise<void> {
  await tx.mediaAsset.updateMany({
    where: { captureJobId, deletedAt: null },
    data: { bytes: toDbBytes(Buffer.alloc(0)), byteSize: 0, deletedAt: at, sha256: "deleted" },
  });
}

export class PostgresPhotoStorage implements PhotoStorage {
  constructor(private readonly db: PrismaClient = prisma) {}

  async put(input: PhotoPut): Promise<StoredPhoto> {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${input.tenantId}, true)`;
      return putPhoto(tx, input);
    });
  }

  async get(tenantId: string, captureJobId: string, kind: PhotoKind) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      const row = await tx.mediaAsset.findFirst({
        where: { tenantId, captureJobId, kind, deletedAt: null },
      });
      if (!row || row.byteSize === 0) return null;
      return { bytes: Buffer.from(row.bytes), mimeType: row.mimeType };
    });
  }

  async deleteAll(tenantId: string, captureJobId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      await deleteStoredPhotos(tx, captureJobId, new Date());
    });
  }
}

export function getPhotoStorage(): PhotoStorage {
  return new PostgresPhotoStorage();
}
