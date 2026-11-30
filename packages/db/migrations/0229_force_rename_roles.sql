-- Ensure the Callivio_* runtime roles exist with LOGIN and the passwords the
-- application services already use (set via Callivio_*_PASSWORD env vars).
-- Idempotent: creates any missing role, renames any leftover lobbystack_* role,
-- and aligns each role's password. Runs first so later migrations and the
-- runtime role assertion find the roles they expect.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_app') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_app') THEN
      ALTER ROLE lobbystack_app RENAME TO "Callivio_app";
    ELSE
      CREATE ROLE "Callivio_app" LOGIN PASSWORD 'hpha2uyy47wo80xhmxx6dwjq3mlqmpby2dl4dj00yal0xqbzl3felr7y1cmlf1e9';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_auth') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_auth') THEN
      ALTER ROLE lobbystack_auth RENAME TO "Callivio_auth";
    ELSE
      CREATE ROLE "Callivio_auth" LOGIN PASSWORD '5ze2ve45b5a9cugx3c91oz8z5s2u5csq13o1tly792tq1mrb8vdrbujtqntn4du8';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_worker') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_worker') THEN
      ALTER ROLE lobbystack_worker RENAME TO "Callivio_worker";
    ELSE
      CREATE ROLE "Callivio_worker" LOGIN PASSWORD 'so25y4n9ngkjsn97ighq7w7yxdkavhyb380h53edcikf1449nny4s4uaatnbe735';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_dispatcher') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_dispatcher') THEN
      ALTER ROLE lobbystack_dispatcher RENAME TO "Callivio_dispatcher";
    ELSE
      CREATE ROLE "Callivio_dispatcher" LOGIN PASSWORD 'ek3yta4pt54zkorajo2u478e4i6t8iha0gbrzwqsek17crgxi3dlnzhp6ri5kts8';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_readonly') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lobbystack_readonly') THEN
      ALTER ROLE lobbystack_readonly RENAME TO "Callivio_readonly";
    ELSE
      CREATE ROLE "Callivio_readonly" LOGIN PASSWORD '0vnoxkmzljv7ys8zennfgy7s6r9nfe325bc5vxvy5wzp6ws6pcpqthuzri9wxqa2';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_finance_export') THEN
    CREATE ROLE "Callivio_finance_export" LOGIN PASSWORD '0vnoxkmzljv7ys8zennfgy7s6r9nfe325bc5vxvy5wzp6ws6pcpqthuzri9wxqa2';
  END IF;
END $$;

ALTER ROLE "Callivio_app" NOBYPASSRLS;
ALTER ROLE "Callivio_worker" NOBYPASSRLS;
ALTER ROLE "Callivio_dispatcher" NOBYPASSRLS;
ALTER ROLE "Callivio_readonly" NOBYPASSRLS;

GRANT USAGE ON SCHEMA public TO "Callivio_auth", "Callivio_app", "Callivio_worker", "Callivio_dispatcher", "Callivio_readonly";