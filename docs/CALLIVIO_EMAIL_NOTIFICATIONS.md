# CALLIVIO AI — Email Notifications (PROMPT 13/60)

## Verified provider
Email is SMTP via `SmtpEmailProvider` (`packages/providers/src/email/smtp.ts:59`). It renders localized text/HTML templates, derives a deterministic Message-ID from the idempotency key, adds RFC 8058 unsubscribe headers for marketing templates and classifies permanent 5xx failures. Staging uses Resend's **SMTP service**, not a Resend API integration. Env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`. Missing SMTP configuration makes account-critical mail fail; the worker logs this explicitly.

## Genuine workflows
Email verification, password reset, account setup, passkeys, invitations, operator alerts and call summaries, welcome/plan reminders, number trial/release notices, feedback and partner pool alerts. Marketing recipients are suppressed at send time. `/api/email/unsubscribe` and `/subscribe` use signed tokens, are rate-limited and implement RFC 8058 one-click.

## Not implemented here
No business-editable email template API, no preview-and-send action in the dashboard, no new email provider, and no claim of delivery without provider acceptance. `testEmail` locale keys remain unused because sending a test would be a real message.

## Privacy
Customer emails never include internal notes or CRM data. The read-only template page shows variable placeholders with sample values only.
