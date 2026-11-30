-- Tenant isolation for a non-owner app role.
-- The table owner (the usual Neon role) bypasses RLS unless you connect as a
-- role without BYPASSRLS. The application also filters every query by tenantId
-- and sets app.tenant_id inside each transaction.

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'Location',
    'Stylist',
    'Service',
    'Appointment',
    'CaptureJob',
    'MediaAsset',
    'Edit',
    'Consent',
    'Caption',
    'Post',
    'PushSubscription',
    'PromptDispatch',
    'LoginAttempt',
    'AuditLog'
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
