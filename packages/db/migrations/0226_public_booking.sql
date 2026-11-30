-- Public booking page configuration, secure customer access tokens and
-- backend booking events. Appointments and availability remain in the
-- existing tables; nothing here creates a second appointment system.
CREATE TABLE IF NOT EXISTS public.booking_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  public_name varchar(160),
  public_description text,
  logo_object_id uuid REFERENCES public.storage_objects(id) ON DELETE SET NULL,
  phone varchar(32),
  email text,
  address text,
  website_url text,
  welcome_heading varchar(200),
  intro_text text,
  primary_color varchar(16),
  accent_color varchar(16),
  show_logo boolean NOT NULL DEFAULT true,
  advance_days integer NOT NULL DEFAULT 60 CHECK (advance_days BETWEEN 1 AND 365),
  minimum_notice_minutes integer NOT NULL DEFAULT 120 CHECK (minimum_notice_minutes BETWEEN 0 AND 10080),
  cancellation_hours integer NOT NULL DEFAULT 24 CHECK (cancellation_hours BETWEEN 0 AND 720),
  rescheduling_hours integer NOT NULL DEFAULT 24 CHECK (rescheduling_hours BETWEEN 0 AND 720),
  require_email boolean NOT NULL DEFAULT false,
  require_phone boolean NOT NULL DEFAULT true,
  require_notes boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id)
);

CREATE TABLE IF NOT EXISTS public.public_booking_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  token_hash varchar(128) NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('confirmation', 'manage')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, token_hash),
  UNIQUE (business_id, appointment_id, kind)
);
CREATE INDEX IF NOT EXISTS public_booking_tokens_business_idx
  ON public.public_booking_tokens (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  event_type varchar(32) NOT NULL CHECK (event_type IN ('booking_completed', 'booking_failed', 'cancelled', 'rescheduled')),
  source varchar(32) NOT NULL DEFAULT 'public_booking_page',
  reason varchar(64),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_events_business_type_idx
  ON public.booking_events (business_id, event_type, created_at DESC);

ALTER TABLE public.booking_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_pages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS booking_pages_tenant_isolation ON public.booking_pages;
CREATE POLICY booking_pages_tenant_isolation ON public.booking_pages
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.public_booking_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_booking_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS public_booking_tokens_tenant_isolation ON public.public_booking_tokens;
CREATE POLICY public_booking_tokens_tenant_isolation ON public.public_booking_tokens
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS booking_events_tenant_isolation ON public.booking_events;
CREATE POLICY booking_events_tenant_isolation ON public.booking_events
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system','worker','dispatcher') OR app.has_business_membership(business_id)));

DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app','callivio_app','lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_pages TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_booking_tokens TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.booking_events TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker','callivio_worker','lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.booking_pages TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.public_booking_tokens TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.booking_events TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly','callivio_readonly','lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.booking_pages TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.public_booking_tokens TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.booking_events TO %I', role_name);
    END IF;
  END LOOP;
END $$;
