CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_migrator') THEN
    CREATE ROLE "Callivio_migrator" NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_auth') THEN
    CREATE ROLE "Callivio_auth" NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_app') THEN
    CREATE ROLE "Callivio_app" NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_worker') THEN
    CREATE ROLE "Callivio_worker" NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_dispatcher') THEN
    CREATE ROLE "Callivio_dispatcher" NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'Callivio_readonly') THEN
    CREATE ROLE "Callivio_readonly" NOLOGIN;
  END IF;
END
$$;

ALTER ROLE "Callivio_app" NOBYPASSRLS;
ALTER ROLE "Callivio_worker" NOBYPASSRLS;
ALTER ROLE "Callivio_dispatcher" NOBYPASSRLS;
ALTER ROLE "Callivio_readonly" NOBYPASSRLS;

GRANT USAGE ON SCHEMA public TO "Callivio_auth", "Callivio_app", "Callivio_worker", "Callivio_dispatcher", "Callivio_readonly";
