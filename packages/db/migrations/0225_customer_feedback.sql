-- Customer Feedback: requests, responses, service recovery cases, templates
-- and official public review links. Private feedback and public reviews stay
-- separate; nothing here can publish a review on a customer's behalf.

CREATE TABLE IF NOT EXISTS public.feedback_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
    interaction_type varchar(32) NOT NULL CHECK (interaction_type IN ('appointment', 'call', 'web_chat', 'staff')),
    interaction_id uuid,
    channel varchar(16) NOT NULL CHECK (channel IN ('sms', 'email')),
    token_hash varchar(128) NOT NULL,
    short_code varchar(64) NOT NULL,
    status varchar(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'responded', 'expired')),
    provider_status varchar(64),
    failure_reason varchar(64),
    sent_at timestamptz,
    delivered_at timestamptz,
    expires_at timestamptz NOT NULL,
    responded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id, interaction_type, interaction_id, channel),
    UNIQUE (business_id, short_code)
);
CREATE INDEX IF NOT EXISTS feedback_requests_business_status_idx ON public.feedback_requests (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_requests_business_contact_idx ON public.feedback_requests (business_id, contact_id);
CREATE INDEX IF NOT EXISTS feedback_requests_expiry_idx ON public.feedback_requests (expires_at) WHERE status IN ('pending', 'sent');

CREATE TABLE IF NOT EXISTS public.feedback_responses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    request_id uuid NOT NULL REFERENCES public.feedback_requests(id) ON DELETE CASCADE,
    contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
    appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
    call_id uuid REFERENCES public.calls(id) ON DELETE SET NULL,
    service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
    rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment text,
    sentiment varchar(16) CHECK (sentiment IN ('positive', 'neutral', 'negative', 'mixed', 'unclear')),
    sentiment_source varchar(16) CHECK (sentiment_source IN ('ai', 'human')),
    sentiment_confidence integer CHECK (sentiment_confidence IS NULL OR (sentiment_confidence BETWEEN 0 AND 100)),
    classification_status varchar(16) NOT NULL DEFAULT 'pending' CHECK (classification_status IN ('pending', 'completed', 'failed', 'corrected')),
    classification_error varchar(32),
    review_status varchar(16) NOT NULL DEFAULT 'new' CHECK (review_status IN ('new', 'reviewed', 'resolved')),
    assignee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    internal_notes text,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (request_id)
);
CREATE INDEX IF NOT EXISTS feedback_responses_business_submitted_idx ON public.feedback_responses (business_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS feedback_responses_business_rating_idx ON public.feedback_responses (business_id, rating);
CREATE INDEX IF NOT EXISTS feedback_responses_business_service_idx ON public.feedback_responses (business_id, service_id);
CREATE INDEX IF NOT EXISTS feedback_responses_business_review_idx ON public.feedback_responses (business_id, review_status);

CREATE TABLE IF NOT EXISTS public.service_recovery_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    response_id uuid NOT NULL REFERENCES public.feedback_responses(id) ON DELETE CASCADE,
    contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
    status varchar(24) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'needs_review', 'assigned', 'contact_requested', 'in_progress', 'resolved', 'closed')),
    assignee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    resolution text,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id, response_id)
);
CREATE INDEX IF NOT EXISTS service_recovery_cases_business_status_idx ON public.service_recovery_cases (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS service_recovery_cases_assignee_idx ON public.service_recovery_cases (business_id, assignee_user_id);

CREATE TABLE IF NOT EXISTS public.feedback_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    kind varchar(48) NOT NULL CHECK (kind IN ('appointment_request', 'post_service_request', 'post_call_request', 'acknowledgment', 'follow_up', 'recovery_acknowledgment')),
    channel varchar(16) NOT NULL CHECK (channel IN ('sms', 'email')),
    body text NOT NULL,
    enabled boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id, kind, channel, version)
);
CREATE INDEX IF NOT EXISTS feedback_templates_business_idx ON public.feedback_templates (business_id, kind, channel);

CREATE TABLE IF NOT EXISTS public.public_review_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    provider varchar(32) NOT NULL DEFAULT 'google' CHECK (provider = 'google'),
    url text NOT NULL,
    verified boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (business_id, provider)
);

DO $$
DECLARE t text; r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['feedback_requests','feedback_responses','service_recovery_cases','feedback_templates','public_review_links'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_tenant_isolation', t);
    EXECUTE format('CREATE POLICY %I ON public.%I USING (business_id = app.current_business_id() AND (app.current_actor_type() IN (''system'',''worker'',''dispatcher'') OR app.has_business_membership(business_id))) WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN (''system'',''worker'',''dispatcher'') OR app.has_business_membership(business_id)))', t || '_tenant_isolation', t);
    FOREACH r IN ARRAY ARRAY['Callivio_app','callivio_app','lobbystack_app'] LOOP
      IF to_regrole(r) IS NOT NULL THEN EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO %I', t, r); END IF;
    END LOOP;
    FOREACH r IN ARRAY ARRAY['Callivio_worker','callivio_worker','lobbystack_worker'] LOOP
      IF to_regrole(r) IS NOT NULL THEN EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO %I', t, r); END IF;
    END LOOP;
    FOREACH r IN ARRAY ARRAY['Callivio_readonly','callivio_readonly','lobbystack_readonly'] LOOP
      IF to_regrole(r) IS NOT NULL THEN EXECUTE format('GRANT SELECT ON public.%I TO %I', t, r); END IF;
    END LOOP;
  END LOOP;
END $$;
