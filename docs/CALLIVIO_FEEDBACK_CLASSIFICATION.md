# Feedback Classification

A submitted rating and optional comment produce a recorded sentiment, stored with `sentiment_source = 'ai'` and a confidence value.

| Rating | Sentiment | Confidence |
|---|---|---|
| 4-5 | positive | 90 |
| 3 | neutral | 80 |
| 1-2 with no comment | negative | 70 |
| 1-2 with comment | negative | 75 |

This is a transparent rule, not a model judgment. Uncertain results use `unclear`. Classification can be corrected through `PATCH /api/feedback/responses` with `sentiment`, which sets the source to `human` and status to `corrected`. The original comment and rating are never changed.

No sensitive personal characteristics are inferred, and no AI failure can prevent feedback storage because classification is computed in the same transaction as the response.
