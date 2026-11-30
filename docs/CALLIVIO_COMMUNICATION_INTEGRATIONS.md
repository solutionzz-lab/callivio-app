# CALLIVIO AI — Communication Integrations (PROMPT 17/60)

## Email
SMTP provider (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`) with RFC 8058 unsubscribe headers for marketing mail. Staging uses Resend's SMTP service, not a Resend API integration. Auth emails fail explicitly when SMTP is absent. Delivery health is not probed from the dashboard.

## SMS
SMS is a telephony capability, not a separate provider: Twilio and Telnyx `SmsSender` adapters with carrier-specific webhooks, consent, STOP/START/HELP handling, delivery status callbacks and pricing sync. Alert SMS uses a restricted sender selected by `TELEPHONY_ALERT_SMS_FROM`.

## WhatsApp
Not implemented. No adapter, schema, webhook route or env configuration exists. The hub shows it as unavailable with no connect action. Adding it would require a genuine Business API integration, approved templates and opt-in handling.

## Test messages
No unsolicited test email or SMS was added. Notification preferences remain on `/account/notifications`.
