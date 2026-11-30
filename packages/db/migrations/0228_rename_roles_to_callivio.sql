-- Rename the LobbyStack-provisioned roles to the Callivio role names the runtime expects.
-- The migrator role keeps its name (the migrate job connects as it); only the
-- unprivileged runtime roles are renamed. Passwords are unchanged by ALTER ROLE RENAME.

ALTER ROLE lobbystack_app RENAME TO "Callivio_app";
ALTER ROLE lobbystack_auth RENAME TO "Callivio_auth";
ALTER ROLE lobbystack_worker RENAME TO "Callivio_worker";
ALTER ROLE lobbystack_dispatcher RENAME TO "Callivio_dispatcher";
ALTER ROLE lobbystack_readonly RENAME TO "Callivio_readonly";
ALTER ROLE lobbystack_finance_export RENAME TO "Callivio_finance_export";