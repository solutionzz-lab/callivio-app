# Voice Improvement Recommendations

Voice Intelligence generates evidence-based recommendations for improving AI receptionist performance.

## Categories

- `knowledge_base` - Add missing knowledge
- `greeting` - Improve greeting instructions
- `booking_flow` - Review unsuccessful booking flow
- `transfer_destination` - Verify staff transfer destination
- `telephony` - Investigate recurring telephony failures
- `handling_instruction` - Improve handling of frequently misunderstood questions
- `other` - Other improvements

## Statuses

- `open` - Awaiting action
- `dismissed` - Dismissed by staff
- `addressed` - Marked as addressed

## Rules

- Recommendations are derived from actual call patterns (knowledge gaps, incomplete transcripts, transfers, failures).
- Each recommendation links to supporting evidence.
- Staff can dismiss or mark recommendations as addressed.
- No automatic changes to agent configuration.
- No invented improvement percentages or guaranteed results.
- Source is tracked: `ai`, `human`, or `system_rules`.
