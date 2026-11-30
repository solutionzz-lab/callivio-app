# Call Quality Rubric

Voice Intelligence evaluates calls across six dimensions. Each dimension is scored 0-100 based on available evidence.

## Dimensions

### Greeting Quality
- Score: 80 if the opening turn includes a greeting (hello, hi, thanks); 40 if not.
- Evidence: "Opening turn includes a greeting" or "Opening turn lacks a clear greeting"
- Missing evidence: null score, evidenceAvailable = false

### Understanding
- Score: 75 if caller provided details and assistant asked a follow-up; 50 if caller provided details but no follow-up.
- Evidence: "Caller provided details" or "Caller provided minimal detail"
- Missing evidence: null score when caller provided fewer than 15 characters

### Knowledge Accuracy
- Score: 70 if assistant responses include specific details (numbers, prices, hours).
- Evidence: "Assistant responses include specific details" or "No specific details detected in responses"
- Missing evidence: null score when no specific details are detected

### Booking Quality
- Score: 90 if a booking outcome is indicated in the disposition.
- Evidence: "Disposition indicates booking-related outcome" or "No booking outcome detected"
- Missing evidence: null score when no booking outcome detected

### Conversation Handling
- Score: 80 if the call completed without spam or content block flags.
- Evidence: "Call completed without spam or content block flags" or "Call has negative disposition flags"
- Evidence always available (based on disposition).

### Closing Quality
- Score: 75 if the call has a recorded disposition or end reason.
- Evidence: "Call has a recorded disposition/end reason" or "Call lacks a clear ending"
- Missing evidence: null score when no disposition exists

## Missing evidence handling

Dimensions with missing evidence are marked `evidenceAvailable: false` and receive a `null` score. They are not counted as failures. The overall score is computed as the average of only the scored dimensions.

## Versioning

The current rubric version is `voice-intelligence-v1`. Evaluation versions are preserved: re-running the same call with the same version updates the existing evaluation; a new version creates a new evaluation record.
