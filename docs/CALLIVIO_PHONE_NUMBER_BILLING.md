# CALLIVIO AI — Phone Number Billing (PROMPT 11/60)

## Existing treatment
The first dedicated destination number is included in the subscription (decision CD-11). During a trial, a number can be claimed without a paid plan under the verified-phone rules (`phoneNumbers.ts:135-228`). Extra numbers require a live plan and an active monthly add-on; the price comes from `extraNumberPriceFor` and the add-on is purchased through Polar checkout before the first extra number is claimed (`extraNumbers.ts`, `billing-add-ons.tsx`).

`business_number_charges` (`0216_extra_numbers.sql`) records one row per chargeable number with `monthlyPriceCents`, `monthsSettled` and `monthsCharged`. A DB trigger settles the oldest numbers beyond the included one only while the add-on is live. The worker reports Polar meter events with idempotency key `extra-number:<charge>:<month>`. Number rental is not a `billing_usage_events` usage kind; voice seconds, SMS segments and chat tokens remain separate usage meters.

## What the dashboard shows
The Phone Numbers table and detail card show `monthlyPriceCents` from `GET /api/phone-numbers`, which is `null` for an included or free number. The UI labels `null` as "Included in plan" and never invents a price. When pricing is not configured it says so instead of showing a number.

## Explicitly not implemented
No hardcoded extra-number price, no automatic rental fee for the first number, no new overage rules, no carrier invoice id on telephony records, and no bulk download. Customer carrier forwarding charges remain the customer's separate expense and are disclosed in the forwarding wizard.
