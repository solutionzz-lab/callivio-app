# Satisfaction Analytics

All metrics come from records in the selected date window.

| Metric | Formula |
|---|---|
| Total responses | Count of `feedback_responses` submitted in the window |
| Average rating | Mean of submitted ratings, rounded to two decimals |
| Positive | Responses rated 4 or 5 |
| Neutral | Responses rated 3 |
| Negative | Responses rated 1 or 2 |
| Delivered requests | Requests with status `delivered` or `responded` |
| Response rate | Valid submissions / successfully delivered eligible requests |
| Pending requests | Requests with status `pending` or `sent` |
| Open recovery cases | Cases whose status is not `resolved` or `closed` |
| By channel | Delivered or responded requests grouped by channel |

Failed, pending and expired requests are excluded from the response-rate denominator. Duplicate requests cannot exist for one interaction and channel. Missing responses are not negative feedback. Service recovery resolution rate is not shown until enough resolved cases exist to define the denominator clearly.

No benchmarking and no revenue figure is reported.
