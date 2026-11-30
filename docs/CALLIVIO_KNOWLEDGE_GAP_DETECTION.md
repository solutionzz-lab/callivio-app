# Knowledge Gap Detection

Voice Intelligence detects knowledge gaps from call transcripts and summaries.

## How it works

When a call evaluation identifies that the AI could not answer a question confidently, a knowledge gap is recorded with:
- Topic: The subject area (e.g., "pricing", "business hours")
- Question: The customer's question (truncated, no personal details)
- Evidence: The transcript or summary evidence
- Occurrence count: How many times this gap was seen
- Suggested improvement: What knowledge base addition would help

## Deduplication

Knowledge gaps are deduplicated by `(business_id, call_id, topic)`. The same topic from the same call increments the occurrence count rather than creating a duplicate record.

## Review workflow

- `pending` - Awaiting review
- `reviewed` - Reviewed by staff
- `addressed` - Knowledge base updated
- `dismissed` - Dismissed as not actionable

## Rules

- Knowledge gaps are suggestions, not verified facts.
- Staff must review before updating the knowledge base.
- No automatic publication of AI-generated knowledge.
- Personal details are not stored in gap records.
