ALTER TABLE "Stylist" ADD COLUMN "onboardedAt" TIMESTAMP(3);
ALTER TABLE "Stylist" ADD COLUMN "dailyCaptureGoal" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "Stylist" ADD COLUMN "dailyPostGoal" INTEGER NOT NULL DEFAULT 1;
UPDATE "Stylist" SET "onboardedAt" = CURRENT_TIMESTAMP WHERE "onboardedAt" IS NULL;

ALTER TABLE "Service" ADD COLUMN "ticketCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Service" SET "ticketCents" = 28000 WHERE "name" = 'Full Balayage';
UPDATE "Service" SET "ticketCents" = 22000 WHERE "name" = 'Highlights';
UPDATE "Service" SET "ticketCents" = 9500 WHERE "name" = 'Gloss';
UPDATE "Service" SET "ticketCents" = 7500 WHERE "name" = 'Haircut';
UPDATE "Service" SET "ticketCents" = 5500 WHERE "name" = 'Blowout';

CREATE TABLE "DayNudge" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "stylistId" UUID NOT NULL,
    "dayKey" TEXT NOT NULL,
    "recommendedAppointmentId" TEXT NOT NULL DEFAULT '',
    "payloadJson" JSONB NOT NULL,
    "noticeSentAt" TIMESTAMP(3),
    "messageSentAt" TIMESTAMP(3),
    "pushSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DayNudge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DayNudge_stylistId_dayKey_key" ON "DayNudge"("stylistId", "dayKey");
CREATE INDEX "DayNudge_tenantId_dayKey_idx" ON "DayNudge"("tenantId", "dayKey");

ALTER TABLE "DayNudge" ADD CONSTRAINT "DayNudge_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DayNudge" ADD CONSTRAINT "DayNudge_stylistId_fkey" FOREIGN KEY ("stylistId") REFERENCES "Stylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DayNudge" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "DayNudge";
CREATE POLICY tenant_isolation ON "DayNudge" USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
