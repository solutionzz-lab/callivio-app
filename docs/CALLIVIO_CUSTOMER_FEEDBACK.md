# Customer Feedback

The feedback system at `/feedback` collects private customer feedback after real interactions. It does not create public reviews or mix the two data categories.

## What exists

- Requests with hashed, expiring tokens
- A short public rating form
- Submitted responses with rating, optional comment and derived sentiment
- Service recovery cases for ratings of 1 or 2
- Versioned, disabled-by-default templates
- An official public review link field that stores the business's own URL
- Dashboard metrics computed from submitted responses only

## What does not exist

- No Google Business Profile API integration. No public review is read or published.
- No WhatsApp feedback channel.
- No automatic AI analysis beyond the rating-derived sentiment recorded at submission.

## Providers

| Channel | Status |
|---|---|
| SMS request | Uses existing `sms.send`, requires consent and a phone number |
| Email request | Uses existing `email.send`; requires a verified email address on the contact |
| WhatsApp | Not implemented |

## Privacy

Feedback tokens are hashed with SHA-256 and expire after 14 days. One response per request. Internal notes are staff-only and never change the customer's original comment.
