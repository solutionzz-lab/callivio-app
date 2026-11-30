-- Missed Call Recovery: opportunities, rules, attempts and templates.
-- Tenant-scoped; RLS comes from 0002_rls.sql. Source call and contact rows
-- stay in their own tables and are referenced, never copied.
CREATE TABLE IF NOT EXISTS public.call_recovery_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  qualify_dispositions jsonb NOT NULL DEFAULT '["missed","no_answer","busy","abandoned","failed"]'::jsonb,
  follow_up_channel varchar(16) NOT NULL DEFAULT 'none' CHECK (follow_up_channel IN ('none', 'sms', 'email')),
  wait_minutes integer NOT NULL DEFAULT 60 CHECK (wait_minutes BETWEEN 0 AND 10080),
  max_attempts integer NOT NULL DEFAULT 2 CHECK (max_attempts BETWEEN 0 AND 5),
  retry_window_start_hour integer NOT NULL DEFAULT 9 CHECK (retry_window_start_hour BETWEEN 0 AND 23),
  retry_window_end_hour integer NOT NULL DEFAULT 17 CHECK (retry_window_end_hour BETWEEN 0 AND 23),
  notify_staff boolean NOT NULL DEFAULT true,
  template_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id)
);

CREATE TABLE IF NOT EXISTS public.call_recovery_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  kind varchar(32) NOT NULL CHECK (kind IN ('missed_call', 'callback_confirmation', 'callback_reminder', 'appointment_inquiry', 'unsuccessful_callback', 'human_assistance')),
  channel varchar(16) NOT NULL CHECK (channel IN ('sms', 'email')),
  body text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, kind, channel, version)
);
CREATE INDEX IF NOT EXISTS call_recovery_templates_business_idx
  ON public.call_recovery_templates (business_id, kind, channel);

CREATE TABLE IF NOT EXISTS public.call_recovery_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  caller_phone varchar(32),
  category varchar(32) NOT NULL CHECK (category IN ('no_answer', 'busy', 'abandoned', 'disconnected_before_response', 'ai_failed', 'provider_failure', 'transfer_failed', 'callback_requested', 'unknown')),
  source varchar(16) NOT NULL DEFAULT 'provider' CHECK (source IN ('provider', 'ai', 'human')),
  confidence integer CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 100)),
  status varchar(24) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'needs_review', 'callback_requested', 'scheduled', 'in_progress', 'recovered', 'unreachable', 'not_interested', 'do_not_contact', 'closed')),
  priority varchar(16) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  priority_reason text,
  assignee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  detected_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  next_action_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  recovered_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  closed_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, call_id)
);
CREATE INDEX IF NOT EXISTS call_recovery_opportunities_business_status_idx
  ON public.call_recovery_opportunities (business_id, status, detected_at DESC);
CREATE INDEX IF NOT EXISTS call_recovery_opportunities_business_assignee_idx
  ON public.call_recovery_opportunities (business_id, assignee_user_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS call_recovery_opportunities_due_idx
  ON public.call_recovery_opportunities (next_action_at) WHERE next_action_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS call_recovery_opportunities_call_idx
  ON public.call_recovery_opportunities (call_id);

CREATE TABLE IF NOT EXISTS public.call_recovery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES public.call_recovery_opportunities(id) ON DELETE CASCADE,
  channel varchar(16) NOT NULL CHECK (channel IN ('sms', 'email', 'staff_call', 'note')),
  outcome varchar(24) NOT NULL CHECK (outcome IN ('scheduled', 'sent', 'delivered', 'failed', 'reached', 'unreachable', 'not_interested', 'do_not_contact')),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  source varchar(16) NOT NULL DEFAULT 'system' CHECK (source IN ('system', 'human')),
  body text,
  provider_status varchar(64),
  error varchar(32),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS call_recovery_attempts_opportunity_idx
  ON public.call_recovery_attempts (opportunity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS call_recovery_attempts_business_idx
  ON public.call_recovery_attempts (business_id, created_at DESC);

ALTER TABLE public.call_recovery_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_recovery_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS call_recovery_rules_tenant_isolation ON public.call_recovery_rules;
CREATE POLICY call_recovery_rules_tenant_isolation ON public.call_recovery_rules
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.call_recovery_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_recovery_templates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS call_recovery_templates_tenant_isolation ON public.call_recovery_templates;
CREATE POLICY call_recovery_templates_tenant_isolation ON public.call_recovery_templates
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.call_recovery_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_recovery_opportunities FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS call_recovery_opportunities_tenant_isolation ON public.call_recovery_opportunities;
CREATE POLICY call_recovery_opportunities_tenant_isolation ON public.call_recovery_opportunities
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.call_recovery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_recovery_attempts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS call_recovery_attempts_tenant_isolation ON public.call_recovery_attempts;
CREATE POLICY call_recovery_attempts_tenant_isolation ON public.call_recovery_attempts
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_recovery_rules TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_recovery_templates TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_recovery_opportunities TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_recovery_attempts TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_recovery_rules TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_recovery_templates TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_recovery_opportunities TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_recovery_attempts TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.call_recovery_rules TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.call_recovery_templates TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.call_recovery_opportunities TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.call_recovery_attempts TO %I', role_name);
    END IF;
  END LOOP;
END $$;