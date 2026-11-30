# CALLIVIO AI — Message Templates (PROMPT 13/60)

## Current model
Transactional message content is defined in localized code (`notifications.ts` templates and `SmtpEmailProvider` templates), not in a business-editable database table. This guarantees that booking confirmations are only rendered after a confirmed booking and that provider-required STOP/HELP wording cannot be changed by a business.

## Supported variables
`{{business_name}}`, `{{customer_name}}`, `{{service_name}}`, `{{appointment_date}}`, `{{appointment_time}}`, `{{business_phone}}`, `{{booking_reference}}`.

## Read-only page
`/message-templates` lists those variables, previews each system-managed template with bracketed sample placeholders and explicitly states that no message is sent. There is no save action, no free-form HTML editor and no variable injection: the preview renderer replaces only the supported patterns and never renders customer data.

## Not implemented
Business-authored templates, provider-approved WhatsApp templates (no WhatsApp integration exists), HTML template uploads, and a template API. These require product and compliance decisions.
