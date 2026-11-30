# Review Request Links

A business can save its own official public review destination in `public_review_links`. The API validates an HTTPS URL and stores it per business and provider.

## Rules

- The URL must be supplied by the business; nothing is invented.
- No review gating: the link is not conditioned on a positive private rating.
- No redirect or deceptive destination.
- No incentive text and no automatic posting.
- Clicks are not tracked because no privacy-compliant click tracking is configured.

The link can be copied into approved customer communication manually. It is never inserted into a feedback request by the system.
