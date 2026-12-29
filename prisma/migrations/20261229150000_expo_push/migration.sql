CREATE TABLE "ExpoPushToken" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "stylistId" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExpoPushToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExpoPushToken_stylistId_token_key" ON "ExpoPushToken"("stylistId", "token");
CREATE INDEX "ExpoPushToken_tenantId_idx" ON "ExpoPushToken"("tenantId");

ALTER TABLE "ExpoPushToken" ADD CONSTRAINT "ExpoPushToken_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExpoPushToken" ADD CONSTRAINT "ExpoPushToken_stylistId_fkey" FOREIGN KEY ("stylistId") REFERENCES "Stylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExpoPushToken" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ExpoPushToken";
CREATE POLICY tenant_isolation ON "ExpoPushToken" USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
