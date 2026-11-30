ALTER ROLE "Callivio_migrator" SET search_path = public, app, pg_catalog;
ALTER ROLE "Callivio_auth" SET search_path = public, app, pg_catalog;
ALTER ROLE "Callivio_app" SET search_path = public, app, pg_catalog;
ALTER ROLE "Callivio_worker" SET search_path = public, app, pg_catalog;
ALTER ROLE "Callivio_dispatcher" SET search_path = public, app, pg_catalog;
ALTER ROLE "Callivio_readonly" SET search_path = public, app, pg_catalog;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.outbox_messages TO "Callivio_dispatcher";
