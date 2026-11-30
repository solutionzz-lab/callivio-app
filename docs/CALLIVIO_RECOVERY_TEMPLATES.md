# Recovery Templates

Templates live in `call_recovery_templates` and are managed at `/call-recovery/rules`.

## Kinds

`missed_call`, `callback_confirmation`, `callback_reminder`, `appointment_inquiry`, `unsuccessful_callback`, `human_assistance`

## Channels

`sms`, `email`

## Versioning

Each save creates a new version with a unique `(business_id, kind, channel, version)` key. Previous versions stay readable. The body is capped at 1600 characters. The API validates kind, channel and non-empty body.

## Safety

Templates are transactional, not marketing. Customer-provided values are not interpolated. The body is stored as plain text and rendered as text, never HTML. Staff preview the text before saving.
