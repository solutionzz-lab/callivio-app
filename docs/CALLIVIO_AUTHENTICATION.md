# CALLIVIO AI — Authentication & Account Management (PROMPT 04/60)

> Product: CALLIVIO AI — "Every Call. Every Opportunity."
> Operator: 100Solutionz Lab
> Scope: improvements to the existing authentication experience. The authentication provider, database models, session strategy and protected-route logic were **not** rebuilt.

## 1. Existing authentication functionality discovered

Verified in `apps/admin/src/lib/auth.ts` and `apps/admin/src/components/auth-card.tsx`:

| Capability | Existing implementation |
|---|---|
| Provider | Better Auth 1.7.14 (`auth.ts:32-45`, plugins at `:369-407`) |
| Email/password sign-in | `/api/auth/sign-in/email` via `auth/[...all]` (`auth.ts:424-428`) |
| Email/password sign-up | `/api/auth/sign-up/email`, with name, email, password, locale and Turnstile token (`auth-card.tsx:145-159`) |
| Password policy | ≥8 chars, digit, special char, enforced client- and server-side (`password-policy.ts:4-13`) |
| Password hashing | scrypt-family legacy verifier + `hashReplacementPassword` (`password.ts`) |
| Email verification | OTP plugin: hashed OTP, 10-min expiry, 3 attempts, public sender restricted to `forget-password` (`auth.ts:392-407`) |
| OTP resend | Existing UI with per-recipient/IP cooldown, hourly caps and optional Turnstile challenge (`auth-card.tsx:308-330`) |
| Password recovery | `/forgot-password` and `/reset-password/[token]` routes, Better Auth token flow |
| Google sign-in | Conditional on configured provider (`auth-card.tsx:380-387`) |
| Passkeys | Conditional, sign-in only (`auth-card.tsx:202-220`) |
| Turnstile | Signup challenge, optional by env (`auth-card.tsx:136-140,402-406`) |
| Rate limiting | Better Auth per-path rules; Redis-backed when `REDIS_URL` is set (`auth.ts:209-215,506-524`) |
| Sessions | Better Auth server sessions, secure cookies in production (`auth.ts:359-364`) |
| Session revocation | On password reset, password change and other sessions; passkeys deleted (`auth.ts:454-458,576`) |
| CSRF/origin | Proxy origin/referer checks on state-changing `/api/` calls (`proxy.ts:31-40,173-190`) |
| Generic auth errors | Invalid login and duplicate signup return generic messages (`auth-card.tsx:157-159`) |

`REQUIRE_EMAIL_VERIFICATION` currently defaults to false because the code checks `=== "true"` (`auth.ts:414,427`). Verification is implemented and usable, but sign-in is allowed without it unless the deployment sets the env var. This remains a **pending security decision** (PD-03): making it mandatory requires a verified SMTP provider and product approval.

## 2. Login and signup changes in Prompt 04

Implemented in `apps/admin/src/components/auth-card.tsx`:

- **Full name on signup** — new required `Full name` field (`autocomplete="name"`), sent as `name` in the real Better Auth sign-up request instead of deriving a display name from the email local-part.
- **Confirm password on signup** — new required field with mismatch validation before submission. It is a client-side confirmation only; the authoritative password policy stays server-side.
- **Show/hide password** — accessible toggle on the password and confirmation fields using Lucide `Eye`/`EyeOff` icons inside shadcn `InputGroup`/`InputGroupButton`. The toggle is labelled with translated `showPassword`/`hidePassword` strings for both modes.
- **CALLIVIO product lockup** — `ReplacementOnboardingShell` now accepts `showProductBrand`; auth pages render the Prompt 03 `CallivioBrandMark` beneath the deployment's own brand mark. Partner-host auth pages do not show it.
- **Clearer validation** — inline errors for required name and confirmation, plus existing email/password criteria and generic sign-in errors.
- **Copy** — new translation keys in `public/locales/{en,fr,es,sr}/auth.json`; no hardcoded user-facing strings.

Login otherwise keeps its existing flow, capability-gated Google/passkey buttons, return-to handling, forgot-password link and loading states. No social provider is shown unless configured.

## 3. Password recovery and email verification

No backend changes were made. Verified existing behavior:

- Forgot-password posts to Better Auth and always answers generically; account enumeration is avoided.
- Reset tokens are handled by the existing Better Auth route under `/[locale]/reset-password/[token]`, with expiry enforced server-side.
- Signup that returns `token: null`, or sign-in that returns `EMAIL_NOT_VERIFIED`, opens the existing OTP screen; verification posts to `/api/auth/email-otp/verify-email`, then signs the user in.
- Resend uses `/api/auth/email-otp/send-verification-otp` with the existing rate limits and optional Turnstile challenge; repeated abuse is already bounded server-side.
- Success, failure and "use a different email" states are preserved.

Prompt 04 did **not** mark verification complete automatically or simulate success.

## 4. Session and route protection

Preserved unchanged: Better Auth session creation/cookies, `getSafeReturnTo`, proxy CSRF/origin checks, protected `/dashboard`/workspace routes, onboarding stage guards, and sign-out. No token is stored in `localStorage`; the only session-related storage is the short-lived `sessionStorage` verification-recovery marker already present in the codebase.

## 5. Security review outcome

- Password hashing, OTP hashing, reset tokens, rate limits, secure cookies, generic errors and CSRF checks all remain in place.
- New client fields add validation only; they do not weaken or bypass server-side checks.
- No password, OTP, session token or verification secret is logged by the new code.
- Deferred security work: mandatory email verification (needs SMTP + approval), Redis-backed auth rate limiting in every production deployment, and operator MFA — all recorded in `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md`.

## 6. Known limitations

- "Remember me" is not implemented because the current Better Auth email flow does not expose a supported long-lived session option; adding it would require a verified architecture change.
- Confirm-password is client-only; the server relies on its existing password policy.
- Mandatory email verification and MFA remain pending decisions.
- Partner-host auth pages intentionally show the partner brand rather than the CALLIVIO product lockup.
