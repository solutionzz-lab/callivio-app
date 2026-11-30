# CALLIVIO AI — Web Human Handover (PROMPT 18/60)

## Implemented
When `liveChat` is enabled, the agent can call `requestTeamMember` during configured business hours. The domain marks the conversation `human_handoff`, alerts operators through the existing notification pipeline, and schedules a three-minute expiry. If nobody joins, a canned fallback message is posted. Staff joining via the dashboard thread takes over; AI replies are suppressed while handoff is active, and a quiet-return rule resumes the bot after ten minutes for requested handoffs.

## Visitor experience
The iframe shows a handoff banner and the first name of the team member who joined. SSE events notify the visitor of conversation changes without carrying message text.

## Limitations
This is a callback/dashboard-thread handover, not a full live-chat queue with presence or capacity checks. No phone transfer from web chat exists, no private staff contact details are shown, and no SLA or "human available" promise is made. Handover is unavailable outside configured opening hours.
