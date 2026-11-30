# Missed Call Recovery

Missed Call Recovery is the dashboard at `/call-recovery`. It turns calls the business did not handle into trackable recovery opportunities, then lets staff schedule and record follow-ups.

## What it does

- Detects missed calls from provider status and disposition, not from arbitrary duration thresholds.
- Creates one recovery opportunity per call, with category, source, detection time and status.
- Lets staff assign, schedule, prioritize, note and close opportunities.
- Sends SMS follow-up only when the contact agreed to texts and the rules are explicitly enabled.
- Records every attempt and every manual action in the audit log.
- Reports separate counts for scheduled, attempted, reached, recovered and unreachable outcomes.

## What it does not do

- It does not make outbound AI calls. The current telephony adapters route and transfer inbound calls; they contain no dial operation. Staff callback tasks are the supported workflow.
- It does not send WhatsApp messages. No WhatsApp provider exists in this repo.
- It does not treat a missed call as marketing consent.
- It does not create customers or leads that do not already exist.

## Channels

| Channel | Status |
|---|---|
| Staff callback task | Implemented |
| SMS follow-up | Implemented, requires consent and explicit business enablement |
| Email follow-up | Schema and rules ready; provider send is not wired to a verified business sender |
| Outbound AI calling | Not supported by current telephony adapters |
| WhatsApp | Not implemented |

## Default behavior

Automation is off. A business owner must enable follow-up in the rules page. Before that, eligible calls become opportunities in `needs_review` and nobody is contacted.
