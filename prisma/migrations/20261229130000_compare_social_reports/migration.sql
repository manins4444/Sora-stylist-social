ALTER TABLE "Stylist" ADD COLUMN "notifyChannel" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "Stylist" ADD COLUMN "notifyEmailEnc" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Stylist" ADD COLUMN "notifyPhoneEnc" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Stylist" ADD COLUMN "weeklyOptOut" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CaptureJob" ADD COLUMN "lookJson" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "CaptureJob" ADD COLUMN "photoMetricsJson" JSONB;

ALTER TABLE "Post" ADD COLUMN "platformPostId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Post" ADD COLUMN "likes" INTEGER;
ALTER TABLE "Post" ADD COLUMN "comments" INTEGER;
ALTER TABLE "Post" ADD COLUMN "views" INTEGER;
ALTER TABLE "Post" ADD COLUMN "shares" INTEGER;
ALTER TABLE "Post" ADD COLUMN "engagementAt" TIMESTAMP(3);

CREATE TABLE "SocialAccount" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "stylistId" UUID NOT NULL,
    "platform" TEXT NOT NULL,
    "platformUserId" TEXT NOT NULL DEFAULT '',
    "username" TEXT NOT NULL DEFAULT '',
    "accessTokenEnc" TEXT NOT NULL,
    "refreshTokenEnc" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SocialAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AppNotice" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "stylistId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT NOT NULL DEFAULT '/dashboard',
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppNotice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WeeklyReport" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "stylistId" UUID NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SocialAccount_stylistId_platform_key" ON "SocialAccount"("stylistId", "platform");
CREATE INDEX "SocialAccount_tenantId_idx" ON "SocialAccount"("tenantId");
CREATE INDEX "AppNotice_tenantId_stylistId_createdAt_idx" ON "AppNotice"("tenantId", "stylistId", "createdAt");
CREATE UNIQUE INDEX "WeeklyReport_stylistId_weekStart_key" ON "WeeklyReport"("stylistId", "weekStart");
CREATE INDEX "WeeklyReport_tenantId_weekStart_idx" ON "WeeklyReport"("tenantId", "weekStart");

ALTER TABLE "SocialAccount" ADD CONSTRAINT "SocialAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialAccount" ADD CONSTRAINT "SocialAccount_stylistId_fkey" FOREIGN KEY ("stylistId") REFERENCES "Stylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppNotice" ADD CONSTRAINT "AppNotice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppNotice" ADD CONSTRAINT "AppNotice_stylistId_fkey" FOREIGN KEY ("stylistId") REFERENCES "Stylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_stylistId_fkey" FOREIGN KEY ("stylistId") REFERENCES "Stylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'SocialAccount',
    'AppNotice',
    'WeeklyReport'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING ("tenantId" = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      table_name
    );
  END LOOP;
END $$;
