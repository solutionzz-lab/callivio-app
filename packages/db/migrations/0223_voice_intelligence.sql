-- Voice Intelligence: call quality evaluation, sentiment/intent analysis,
-- knowledge gap detection, and improvement recommendations.
-- All tables are tenant-scoped via business_id and inherit RLS from 0002_rls.sql.

CREATE TABLE IF NOT EXISTS public.call_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  evaluation_version varchar(32) NOT NULL DEFAULT 'voice-intelligence-v1',
  status varchar(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'skipped')),
  source varchar(32) NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'human')),
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  overall_score double precision CHECK (overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 100)),
  evidence_available boolean NOT NULL DEFAULT false,
  processing_error text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (call_id, evaluation_version)
);

CREATE INDEX IF NOT EXISTS call_evaluations_business_status_idx
  ON public.call_evaluations (business_id, status);
CREATE INDEX IF NOT EXISTS call_evaluations_business_call_idx
  ON public.call_evaluations (business_id, call_id);
CREATE INDEX IF NOT EXISTS call_evaluations_call_id_idx
  ON public.call_evaluations (call_id);
CREATE INDEX IF NOT EXISTS call_evaluations_reviewed_idx
  ON public.call_evaluations (reviewed_by, reviewed_at) WHERE reviewed_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.call_evaluation_dimensions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.call_evaluations(id) ON DELETE CASCADE,
  dimension varchar(64) NOT NULL,
  score double precision CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  evidence text,
  evidence_available boolean NOT NULL DEFAULT false,
  source varchar(32) NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'human')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS call_eval_dims_evaluation_idx
  ON public.call_evaluation_dimensions (evaluation_id);
CREATE INDEX IF NOT EXISTS call_eval_dims_business_dimension_idx
  ON public.call_evaluation_dimensions (business_id, dimension);

CREATE TABLE IF NOT EXISTS public.sentiment_intent_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  sentiment varchar(32) CHECK (sentiment IN ('positive', 'neutral', 'negative', 'mixed', 'unclear')),
  sentiment_confidence double precision CHECK (sentiment_confidence IS NULL OR (sentiment_confidence >= 0 AND sentiment_confidence <= 100)),
  intent varchar(64) CHECK (intent IN ('appointment_booking', 'appointment_change', 'service_information', 'pricing', 'location_hours', 'complaint', 'general_inquiry', 'human_assistance', 'spam', 'unclear')),
  intent_confidence double precision CHECK (intent_confidence IS NULL OR (intent_confidence >= 0 AND intent_confidence <= 100)),
  source varchar(32) NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'human')),
  corrected_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  corrected_at timestamptz,
  evidence text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (call_id)
);

CREATE INDEX IF NOT EXISTS sentiment_intent_business_call_idx
  ON public.sentiment_intent_analyses (business_id, call_id);
CREATE INDEX IF NOT EXISTS sentiment_intent_sentiment_idx
  ON public.sentiment_intent_analyses (business_id, sentiment) WHERE sentiment IS NOT NULL;
CREATE INDEX IF NOT EXISTS sentiment_intent_intent_idx
  ON public.sentiment_intent_analyses (business_id, intent) WHERE intent IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.knowledge_gaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  topic varchar(255) NOT NULL,
  question text NOT NULL,
  evidence text,
  occurrence_count integer NOT NULL DEFAULT 1 CHECK (occurrence_count > 0),
  review_status varchar(32) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'reviewed', 'addressed', 'dismissed')),
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  knowledge_document_id uuid REFERENCES public.knowledge_documents(id) ON DELETE SET NULL,
  suggested_improvement text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS knowledge_gaps_business_status_idx
  ON public.knowledge_gaps (business_id, review_status);
CREATE INDEX IF NOT EXISTS knowledge_gaps_business_topic_idx
  ON public.knowledge_gaps (business_id, topic);
CREATE INDEX IF NOT EXISTS knowledge_gaps_call_id_idx
  ON public.knowledge_gaps (call_id);

CREATE TABLE IF NOT EXISTS public.improvement_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  call_id uuid REFERENCES public.calls(id) ON DELETE SET NULL,
  category varchar(64) NOT NULL CHECK (category IN ('knowledge_base', 'greeting', 'booking_flow', 'transfer_destination', 'telephony', 'handling_instruction', 'other')),
  title varchar(255) NOT NULL,
  description text NOT NULL,
  evidence text NOT NULL,
  source varchar(32) NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'human')),
  status varchar(32) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'addressed')),
  dismissed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  dismissed_at timestamptz,
  addressed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS improvement_recs_business_status_idx
  ON public.improvement_recommendations (business_id, status);
CREATE INDEX IF NOT EXISTS improvement_recs_business_category_idx
  ON public.improvement_recommendations (business_id, category);
CREATE INDEX IF NOT EXISTS improvement_recs_call_id_idx
  ON public.improvement_recommendations (call_id);

-- RLS policies are inherited from 0002_rls.sql (all tenant tables use
-- business_id = app.current_business_id() with membership check).

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_evaluations TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_evaluation_dimensions TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.sentiment_intent_analyses TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_gaps TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.improvement_recommendations TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_evaluations TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.call_evaluation_dimensions TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.sentiment_intent_analyses TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.knowledge_gaps TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.improvement_recommendations TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.call_evaluations TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.call_evaluation_dimensions TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.sentiment_intent_analyses TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.knowledge_gaps TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.improvement_recommendations TO %I', role_name);
    END IF;
  END LOOP;
END $$;
