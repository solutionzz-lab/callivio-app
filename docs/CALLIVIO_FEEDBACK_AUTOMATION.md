# Feedback Automation

Templates are stored in `feedback_templates` with a version per kind, channel and business. Each new save creates a new version. Templates default to `enabled = false`.

## Kinds

`appointment_request`, `post_service_request`, `post_call_request`, `acknowledgment`, `follow_up`, `recovery_acknowledgment`

## Behavior

A feedback request is created only when a template for the interaction and channel is enabled. No request is sent until an authorized operator calls the send endpoint. The unique interaction key prevents duplicate workflows.

## Safety

Template bodies are plain text, escaped when rendered and capped at 1600 characters. No customer value is interpolated into them. No marketing content is added, and no customer is contacted without consent.
