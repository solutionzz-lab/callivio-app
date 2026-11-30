# Call Outcome Classification

Voice Intelligence classifies call outcomes based on real call records. Classifications are stored separately from original call facts.

## Outcome types

- `appointment_booked` - A confirmed appointment record is linked to the call
- `appointment_inquiry` - Caller asked about appointments without a confirmed booking
- `service_inquiry` - Caller asked about services or business information
- `pricing_inquiry` - Caller asked about pricing
- `lead_captured` - A CRM contact was created during the call
- `information_provided` - General information was provided
- `human_handover` - Call was transferred to a person
- `callback_requested` - Caller requested a callback
- `customer_complaint` - Caller expressed dissatisfaction
- `spam_or_irrelevant` - Call was spam or irrelevant
- `unresolved_inquiry` - No confirmed outcome was stored
- `call_abandoned` - Caller hung up before resolution
- `technical_failure` - Provider or network failure

## Classification sources

- `observed` - Derived from provider facts (call status, disposition, transfer state, booking records)
- `ai_inferred` - Derived from AI-generated summary text
- `human` - Manually corrected by authorized staff

## Rules

- An appointment is never classified as booked without a confirmed appointment record in the appointments table.
- Provider-observed outcomes take precedence over AI-inferred outcomes.
- Human corrections are preserved as separate classification records with source "human".
- Classification history is preserved: older classifications remain in the database.
