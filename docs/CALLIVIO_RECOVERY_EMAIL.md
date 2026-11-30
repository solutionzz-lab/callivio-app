# Recovery Email

Email rules and versioned templates are stored, but no verified business sender is wired to the follow-up job in this release.

An email attempt is recorded only when staff explicitly choose the email channel through the API and a contact email exists. No message is queued until a verified sender is configured for the business. The UI does not present email as a working automatic channel.

## Required work

- A verified per-business from address or existing SMTP sender binding.
- Recipient validation and bounce handling.
- Delivery status from the provider.

When that exists, the same consent and attempt-limit checks used for SMS should apply.
