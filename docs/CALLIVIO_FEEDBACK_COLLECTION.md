# Feedback Collection

Requests are created through `createFeedbackRequest` for an appointment, call, web chat or staff interaction. A request requires an enabled template for the matching interaction type and channel.

## Eligibility

- The interaction type and ID must refer to a real record in this business.
- The contact must exist in this business.
- SMS additionally requires `smsConsentStatus = granted` and no operator block.
- Email requires a verified email address on the contact.

## Duplicates and sending

The unique key `(business_id, interaction_type, interaction_id, channel)` prevents a second request for the same interaction. `sendFeedbackRequest` queues the existing provider job with dedupe key `feedback-request:<id>:send`. A queued job is status `sent` until the provider reports delivery; it is never shown as delivered early.

## Defaults

Automation is off. Templates are saved disabled. Nothing is sent unless an owner enables a template and an authorized operator explicitly requests a send.
