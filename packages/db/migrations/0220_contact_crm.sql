-- CRM extensions: lead stage, follow-ups, safe archive and internal notes.
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS lead_status varchar(32);
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS follow_up_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS follow_up_done_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE INDEX IF NOT EXISTS contacts_business_lead_status_idx
  ON public.contacts (business_id, lead_status) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS contacts_business_follow_up_idx
  ON public.contacts (business_id, follow_up_at)
  WHERE archived_at IS NULL AND follow_up_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  author_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contact_notes_business_contact_idx
  ON public.contact_notes (business_id, contact_id, created_at DESC);

ALTER TABLE public.contact_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_notes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contact_notes_tenant_isolation ON public.contact_notes;
CREATE POLICY contact_notes_tenant_isolation ON public.contact_notes
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));
-- Older databases may still have the pre-rebrand role names. Grant to whichever
-- roles exist so the same migration works in both environments.
DO $$
DECLARE
  candidate text;
  role_name text;
  write_roles text[] := ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'];
  worker_roles text[] := ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'];
  read_roles text[] := ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'];
BEGIN
  FOREACH candidate IN ARRAY write_roles LOOP
    IF to_regrole(candidate) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_notes TO %I', candidate);
    END IF;
  END LOOP;
  FOREACH candidate IN ARRAY worker_roles LOOP
    IF to_regrole(candidate) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_notes TO %I', candidate);
    END IF;
  END LOOP;
  FOREACH candidate IN ARRAY read_roles LOOP
    IF to_regrole(candidate) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.contact_notes TO %I', candidate);
    END IF;
  END LOOP;
END $$;
