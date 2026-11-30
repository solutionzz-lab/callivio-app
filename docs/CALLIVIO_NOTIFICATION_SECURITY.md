# CALLIVIO AI — Notification Security (PROMPT 13/60)

## Tenancy and user scope
`businessNotifications` and `businessNotificationReads` use forced tenant RLS; operator reads are additionally limited to their own user row. `operatorNotificationPreferences` and `operatorNotificationDeliveries` are self-only for operators and worker-only for writes. The new communication-log route filters on the session business and requires an admin role for message bodies.

## Provider credentials and callbacks
SMTP, Twilio and Telnyx credentials stay server-side. Twilio HMAC and Telnyx Ed25519 signatures are validated on SMS/status webhooks. Delivery callbacks update status only after verification; a delayed callback never resends a message. Provider event ids and message ids are preserved for troubleshooting but not exposed as secrets.

## Consent and privacy
STOP/START/HELP is honored through `sms.ts` and `smsConsentEvents`. Manual blocks, unverified phones and missing senders disable SMS preferences. Customer messages contain only the fields built by the notification templates; internal notes and CRM data are never included. Template previews use sample placeholders only.

## Injection and rate limits
The communication log search is parameterized and length-capped. Template previews escape variable output as text. Notification marking accepts 1–100 UUIDs or an explicit `all`. Existing email unsubscribe/subscribe endpoints are signed and rate-limited.

## Tests
New template preview tests and existing bell, preferences, notification, SMS consent, provider webhook and tenant suites were re-run; see the completion report for results.
