-- Privacy and data-management requests. Requests are auditable records, not
-- immediate destructive operations. No data is deleted by creating a row.
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  requested_by_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind varchar(16) NOT NULL CHECK (kind IN ('export', 'delete')),
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'rejected', 'canceled')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS privacy_requests_business_created_idx
  ON public.privacy_requests (business_id, created_at DESC);

ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS privacy_requests_tenant_isolation ON public.privacy_requests;
CREATE POLICY privacy_requests_tenant_isolation ON public.privacy_requests
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.privacy_requests TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.privacy_requests TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.privacy_requests TO %I', role_name);
    END IF;
  END LOOP;
END $$;
