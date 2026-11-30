# Sentiment and Intent Analysis

Voice Intelligence includes a `sentiment_intent_analyses` table for storing sentiment and intent analysis per call.

## Sentiment labels

- `positive` - Caller expressed satisfaction
- `neutral` - No strong emotion detected
- `negative` - Caller expressed dissatisfaction
- `mixed` - Multiple emotions detected
- `unclear` - Insufficient evidence for classification

## Intent labels

- `appointment_booking` - Caller wants to book an appointment
- `appointment_change` - Caller wants to change/cancel an appointment
- `service_information` - Caller asks about services
- `pricing` - Caller asks about pricing
- `location_hours` - Caller asks about location or hours
- `complaint` - Caller has a complaint
- `general_inquiry` - General question
- `human_assistance` - Caller wants to speak to a person
- `spam` - Spam or irrelevant call
- `unclear` - Intent cannot be determined

## Rules

- Sentiment and intent are AI inferences, not verified facts.
- Confidence scores (0-100) indicate the model's certainty.
- Human corrections are tracked separately (source: "human", corrected_by, corrected_at).
- No sensitive personal attributes are inferred.
- Sentiment is not a medical or psychological assessment.
