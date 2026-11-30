# CALLIVIO AI — MFA Implementation (PROMPT 16/60)

## Supported
The current Better Auth configuration includes the `passkey` plugin. Users can add, rename and remove passkeys from Account settings; registration requires a verified email. Passkeys provide phishing-resistant second-factor authentication when used by the provider.

## Not supported
There is no TOTP/authenticator-app MFA plugin, no SMS MFA, and no recovery-code system in the current provider configuration. Prompt 16 therefore does **not** display an MFA enabled/disabled toggle or simulate enrollment. The Security Center states the limitation explicitly.

## Safest compatible path
A future milestone can add a provider-supported TOTP plugin with encrypted secrets, per-user recovery codes, re-authentication before disabling, and audit events. Custom cryptography or homemade TOTP storage should be avoided. MFA status must come from the provider, never from a frontend flag.
