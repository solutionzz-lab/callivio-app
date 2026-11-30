# AI conversation assistance

The Insights tab shows a saved summary, a detected intent and a suggested next step for the open call or conversation. It reads `conversations.summary`, `conversations.current_intent` and the existing handoff state. It makes no model call and invents no customer facts.

## Review rule

Every item is labeled as an AI-assisted suggestion. The Inbox has no send button on this tab, so a person must write and send a reply through the existing conversation composer. Nothing is sent automatically.

## Missing data

When a call has no saved summary, the panel says so. When a conversation has no intent, the field is absent. Provider failures in the original conversation engine do not affect this read path.
