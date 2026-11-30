-- Unified Inbox collaboration state. These tables hold team metadata only:
-- the conversation, message, transcript and call rows stay in their original
-- tables and remain the source of truth for customer-visible content.
CREATE TABLE IF NOT EXISTS public.inbox_conversation_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  channel varchar(32) NOT NULL,
  source_key varchar(80) NOT NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  call_id uuid REFERENCES public.calls(id) ON DELETE CASCADE,
  status varchar(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'waiting_for_staff', 'waiting_for_customer', 'resolved', 'archived')),
  assignee_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  unread_count integer NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  priority varchar(16) CHECK (priority IN ('low', 'normal', 'high')),
  resolved_at timestamptz,
  archived_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, source_key),
  CHECK ((conversation_id IS NULL) <> (call_id IS NULL))
);
CREATE INDEX IF NOT EXISTS inbox_states_business_status_activity_idx
  ON public.inbox_conversation_states (business_id, status, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS inbox_states_business_assignee_idx
  ON public.inbox_conversation_states (business_id, assignee_user_id, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS inbox_states_business_channel_idx
  ON public.inbox_conversation_states (business_id, channel, status);
CREATE INDEX IF NOT EXISTS inbox_states_business_unread_idx
  ON public.inbox_conversation_states (business_id, unread_count)
  WHERE unread_count > 0;
CREATE INDEX IF NOT EXISTS inbox_states_conversation_idx
  ON public.inbox_conversation_states (conversation_id) WHERE conversation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS inbox_states_call_idx
  ON public.inbox_conversation_states (call_id) WHERE call_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.inbox_conversation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  state_id uuid NOT NULL REFERENCES public.inbox_conversation_states(id) ON DELETE CASCADE,
  kind varchar(32) NOT NULL CHECK (kind IN ('note', 'assigned', 'unassigned', 'reassigned', 'status_changed', 'marked_read', 'marked_unread', 'outbound_message', 'handover_requested')),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  body text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'note' OR (body IS NOT NULL AND length(btrim(body)) BETWEEN 1 AND 5000))
);
CREATE INDEX IF NOT EXISTS inbox_events_business_state_created_idx
  ON public.inbox_conversation_events (business_id, state_id, created_at DESC);

ALTER TABLE public.inbox_conversation_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inbox_conversation_states FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inbox_states_tenant_isolation ON public.inbox_conversation_states;
CREATE POLICY inbox_states_tenant_isolation ON public.inbox_conversation_states
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.inbox_conversation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inbox_conversation_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inbox_events_tenant_isolation ON public.inbox_conversation_events;
CREATE POLICY inbox_events_tenant_isolation ON public.inbox_conversation_events
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.inbox_conversation_states TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.inbox_conversation_events TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.inbox_conversation_states TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.inbox_conversation_events TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.inbox_conversation_states TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.inbox_conversation_events TO %I', role_name);
    END IF;
  END LOOP;
END $$;
