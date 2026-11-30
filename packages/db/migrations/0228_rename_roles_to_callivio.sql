-- Role renames now run early in 0053a_rename_roles_to_callivio.sql. This file
-- remains for databases whose journal already recorded it; it is idempotent and
-- does nothing when the Callivio role names are already in place.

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
