# Feedback Forms

The public form lives at `/feedback/[token]` and posts to `/api/feedback/public`.

## Rules

- Tokens are 32-byte random values, stored only as SHA-256 hashes.
- Expired, used or unknown tokens are rejected; no customer data is returned.
- Rating is an integer from 1 to 5. Comments are capped at 2000 characters.
- One response per request, enforced by a unique constraint on `request_id`.
- Comments are stored as text and rendered as text, never as HTML.
- The form asks only for a rating and optional comment. No personal details are requested.

## Confirmation

After a successful submission the form shows a confirmation. No public review link is conditioned on a positive rating.
