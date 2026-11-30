# CALLIVIO AI — Recording Management (PROMPT 10/60)

## What actually exists
There is no carrier-side recording API in the Twilio or Telnyx adapters. Recordings come from GPT-Live sessions: the worker's `call.saveRecording` job downloads the recording from OpenAI, and `persistCallRecording` (`packages/domain/src/server/storage.ts:370`) stores it in the configured storage backend, links `calls.recordingObjectId` only when empty, promotes the object to `ready`, clears its upload expiry and publishes `recording.available`. Web calls and legacy `webrtc` calls are treated as never recorded (`recordingState.ts:22`).

## Access model
Recordings are never exposed as permanent public URLs. The call detail surface obtains a short-lived URL from `GET /api/calls/[callId]/recording`, and audio bytes are served by `GET /api/calls/[callId]/recording/audio` with `operatorRoute` business/ownership checks, `Range` support and `private, no-store` headers. `findDownloadableObject` requires a ready, unexpired object. The call history table shows availability only from the stored recording state.

## Retention
`CONTENT_RETENTION_ENABLED` and `CONTENT_RETENTION_POLICY_JSON` define per-kind day limits; recording objects carry `retentionUntil`. The hourly `privacy.scrubMessage` sweep enqueues `privacy.deleteRecording` for expired objects, and `privacy.cleanupPendingUpload` removes abandoned uploads. The UI shows retention when the API supplies it; it does not expose a delete button, because deletion follows the configured retention policy rather than ad hoc operator action.

## Limitations
No provider recording for Twilio/Telnyx calls, no recording delete-on-demand, no bulk recording download, and no simulated playback. Consent and legal requirements are handled by existing telephony/SMS consent flows; recording is not silently enabled by this milestone.
