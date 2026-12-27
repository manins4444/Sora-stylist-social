import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type Tx = Prisma.TransactionClient;

export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>, timeoutMs = 20_000): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return fn(tx);
    },
    { timeout: timeoutMs, maxWait: 5_000 },
  );
}

export async function writeAudit(
  tx: Tx,
  input: { tenantId: string; actorId: string | null; action: string; entity: string; entityId: string; diff?: unknown },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      tenantId: input.tenantId,
      actorId: input.actorId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      diffJson: (input.diff ?? {}) as Prisma.InputJsonValue,
    },
  });
}
