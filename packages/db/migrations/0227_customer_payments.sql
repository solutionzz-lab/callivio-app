-- Customer Payments: appointment deposits, service prepayments and balances.
-- These are COMPLETELY SEPARATE from CALLIVIO SaaS subscription billing
-- (businesses pay 100Solutionz Lab). Customer payments are business-to-customer
-- transactions for appointments and services.
CREATE TABLE IF NOT EXISTS public.customer_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  -- The business's own customer-facing payment reference, never sequential.
  payment_reference varchar(80) NOT NULL,
  -- Provider transaction identifier, populated after provider confirmation.
  provider_transaction_id varchar(255),
  -- The provider that processed the payment (stripe, etc.).
  provider varchar(32) NOT NULL,
  -- Amount in the business currency's minor unit (cents for USD).
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency varchar(8) NOT NULL DEFAULT 'usd',
  status varchar(32) NOT NULL DEFAULT 'pending' CHECK (status IN (
    'not_required', 'pending', 'requires_action', 'processing',
    'authorized', 'paid', 'partially_paid', 'failed', 'canceled',
    'refund_pending', 'partially_refunded', 'refunded', 'disputed'
  )),
  -- How much of this payment is a deposit vs. full payment.
  payment_mode varchar(32) NOT NULL DEFAULT 'full' CHECK (payment_mode IN (
    'deposit', 'full_payment', 'balance', 'optional'
  )),
  deposit_amount_minor integer CHECK (deposit_amount_minor IS NULL OR deposit_amount_minor >= 0),
  deposit_percent integer CHECK (deposit_percent IS NULL OR deposit_percent BETWEEN 1 AND 100),
  refunded_amount_minor integer NOT NULL DEFAULT 0 CHECK (refunded_amount_minor >= 0),
  receipt_url text,
  receipt_sent_at timestamptz,
  idempotency_key varchar(255) NOT NULL,
  -- When the customer initiated the payment attempt.
  created_at timestamptz NOT NULL DEFAULT now(),
  -- When the provider last confirmed or rejected the payment.
  confirmed_at timestamptz,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  -- Provider-supplied failure reason, scrubbed of sensitive data.
  failure_reason varchar(255),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (business_id, payment_reference),
  UNIQUE (business_id, idempotency_key),
  CHECK (refunded_amount_minor <= amount_minor),
  CHECK (deposit_amount_minor IS NULL OR deposit_amount_minor <= amount_minor)
);
CREATE INDEX IF NOT EXISTS customer_payments_business_status_idx
  ON public.customer_payments (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_payments_business_appointment_idx
  ON public.customer_payments (business_id, appointment_id);
CREATE INDEX IF NOT EXISTS customer_payments_reference_idx
  ON public.customer_payments (business_id, payment_reference);
CREATE INDEX IF NOT EXISTS customer_payments_provider_tx_idx
  ON public.customer_payments (provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES public.customer_payments(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE CASCADE,
  -- The business's own refund reference.
  refund_reference varchar(80) NOT NULL,
  provider_refund_id varchar(255),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency varchar(8) NOT NULL DEFAULT 'usd',
  status varchar(32) NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'requires_action', 'processing', 'succeeded', 'failed', 'canceled'
  )),
  reason varchar(255),
  internal_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  idempotency_key varchar(255) NOT NULL,
  UNIQUE (business_id, refund_reference),
  UNIQUE (business_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS payment_refunds_business_status_idx
  ON public.payment_refunds (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_refunds_payment_idx
  ON public.payment_refunds (payment_id);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  provider varchar(32) NOT NULL,
  event_type varchar(64) NOT NULL,
  provider_event_id varchar(255) NOT NULL,
  -- The payment this event relates to, if any.
  payment_id uuid REFERENCES public.customer_payments(id) ON DELETE CASCADE,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  status varchar(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'skipped', 'failed')),
  error varchar(255),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (business_id, provider, provider_event_id)
);
CREATE INDEX IF NOT EXISTS payment_webhook_events_business_received_idx
  ON public.payment_webhook_events (business_id, received_at DESC);

CREATE TABLE IF NOT EXISTS public.service_payment_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  -- Whether online payment is required for this service.
  payment_required boolean NOT NULL DEFAULT false,
  -- How payment is collected: deposit, full_payment, balance, optional.
  payment_mode varchar(32) NOT NULL DEFAULT 'optional' CHECK (payment_mode IN (
    'deposit', 'full_payment', 'balance', 'optional'
  )),
  -- Fixed deposit amount in minor units, or null when using percentage.
  deposit_amount_minor integer CHECK (deposit_amount_minor IS NULL OR deposit_amount_minor >= 0),
  -- Percentage of the service price to collect as deposit (1-100).
  deposit_percent integer CHECK (deposit_percent IS NULL OR deposit_percent BETWEEN 1 AND 100),
  -- Whether the deposit is refundable according to the cancellation policy.
  deposit_refundable boolean NOT NULL DEFAULT true,
  -- Minutes before the appointment when payment becomes required.
  payment_due_minutes_before integer NOT NULL DEFAULT 0 CHECK (payment_due_minutes_before >= 0),
  -- Deadline for payment before the appointment is auto-cancelled (minutes before).
  payment_deadline_minutes_before integer CHECK (payment_deadline_minutes_before >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, service_id)
);
CREATE INDEX IF NOT EXISTS service_payment_requirements_business_idx
  ON public.service_payment_requirements (business_id);

ALTER TABLE public.customer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS customer_payments_tenant_isolation ON public.customer_payments;
CREATE POLICY customer_payments_tenant_isolation ON public.customer_payments
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_refunds_tenant_isolation ON public.payment_refunds;
CREATE POLICY payment_refunds_tenant_isolation ON public.payment_refunds
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_webhook_events_tenant_isolation ON public.payment_webhook_events;
CREATE POLICY payment_webhook_events_tenant_isolation ON public.payment_webhook_events
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

ALTER TABLE public.service_payment_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_payment_requirements FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_payment_requirements_tenant_isolation ON public.service_payment_requirements;
CREATE POLICY service_payment_requirements_tenant_isolation ON public.service_payment_requirements
  USING (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)))
  WITH CHECK (business_id = app.current_business_id() AND (app.current_actor_type() IN ('system', 'worker', 'dispatcher') OR app.has_business_membership(business_id)));

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['Callivio_app', 'callivio_app', 'lobbystack_app'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_payments TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_refunds TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.payment_webhook_events TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_payment_requirements TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_worker', 'callivio_worker', 'lobbystack_worker'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.customer_payments TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.payment_refunds TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.payment_webhook_events TO %I', role_name);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.service_payment_requirements TO %I', role_name);
    END IF;
  END LOOP;
  FOREACH role_name IN ARRAY ARRAY['Callivio_readonly', 'callivio_readonly', 'lobbystack_readonly'] LOOP
    IF to_regrole(role_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.customer_payments TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.payment_refunds TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.payment_webhook_events TO %I', role_name);
      EXECUTE format('GRANT SELECT ON public.service_payment_requirements TO %I', role_name);
    END IF;
  END LOOP;
END $$;
