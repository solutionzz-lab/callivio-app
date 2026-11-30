-- Force-rename any remaining lobbystack_* roles to Callivio_* roles.
-- Idempotent: skips roles that don't exist (already renamed or never provisioned).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_app') THEN
    ALTER ROLE lobbystack_app RENAME TO "Callivio_app";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_auth') THEN
    ALTER ROLE lobbystack_auth RENAME TO "Callivio_auth";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_worker') THEN
    ALTER ROLE lobbystack_worker RENAME TO "Callivio_worker";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_dispatcher') THEN
    ALTER ROLE lobbystack_dispatcher RENAME TO "Callivio_dispatcher";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_readonly') THEN
    ALTER ROLE lobbystack_readonly RENAME TO "Callivio_readonly";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_finance_export') THEN
    ALTER ROLE lobbystack_finance_export RENAME TO "Callivio_finance_export";
  END IF;
END $$;