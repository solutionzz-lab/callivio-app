# Feedback Security

- Every feedback table carries `business_id` with forced RLS and a tenant policy.
- Ten permissions are checked in the domain layer inside the business transaction.
- Tokens are random and stored only as SHA-256 hashes; expiry and single-use are enforced.
- Public endpoints accept a token, rating and optional comment only. They expose no contact details.
- Comments are stored and rendered as text, never as HTML.
- Internal notes are separate from customer feedback and require a staff role.
- Template saves, request creation, response reviews and recovery changes are audited.
- Retention of related calls, transcripts and recordings follows the existing content-retention policy.

No legal or regulatory compliance is claimed.
