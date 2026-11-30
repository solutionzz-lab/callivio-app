# Recovery WhatsApp

WhatsApp is not implemented in this repository. There is no provider adapter, no message table entry for it, and no webhook parser.

The recovery dashboard does not show WhatsApp as a channel. No message is queued or reported.

## Required work

- A WhatsApp Business provider adapter with approved template support.
- Opt-in and opt-out state per contact.
- Conversation-window enforcement.
- Signature-verified delivery webhooks with duplicate handling.
- Delivery status persisted against the recovery attempt.
