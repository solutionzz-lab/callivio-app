-- Rename the LobbyStack-provisioned roles to the Callivio role names the runtime expects.
-- The migrator role keeps its name (the migrate job connects as it); only the
-- unprivileged runtime roles are renamed. Passwords are unchanged by ALTER ROLE RENAME.
-- Runs before 0054 so later grants name roles that already exist. Idempotent:
-- databases already using the Callivio names are left alone.

DO $roles$
DECLARE
  pair record;
BEGIN
  FOR pair IN
    SELECT * FROM (VALUES
      ('lobbystack_app', 'Callivio_app'),
      ('lobbystack_auth', 'Callivio_auth'),
      ('lobbystack_worker', 'Callivio_worker'),
      ('lobbystack_dispatcher', 'Callivio_dispatcher'),
      ('lobbystack_readonly', 'Callivio_readonly'),
      ('lobbystack_finance_export', 'Callivio_finance_export')
    ) AS v(source, target)
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = pair.source)
       AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = pair.target) THEN
      EXECUTE format('ALTER ROLE %I RENAME TO %I', pair.source, pair.target);
    END IF;
  END LOOP;
END
$roles$;
