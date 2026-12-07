# Benchmark: OnionFork against a plain AI brief

Same 30 requests (`tests/requests.json`), same model (`claude-haiku-5-5`). The baseline is the model given only: "Write a project brief for this client request:" followed by the request, with default settings. Made by `scripts/benchmark.ts`; raw baseline briefs are in `tests/baseline-briefs.json`.

| Measure | Plain AI brief | OnionFork (AI reader) | OnionFork (rules only, no AI) |
|---|---|---|---|
| Briefs returned | 30 of 30 | 30 of 30 | 30 of 30 |
| Time, median (p50) | 10.3 s | 1.1 s | 0.46 ms |
| Time, p95 | 15.1 s | 1.5 s | 1.13 ms |
| Time, slowest | 15.2 s | 1.6 s | 2.44 ms |
| Tokens per brief, in / out (mean) | 269 / 1967 | 890 / 202 | 0 / 0 |
| Cost per brief | $0.00101 (Rs 0.091) | $0.00019 (Rs 0.017) | nothing |
| Cost per 1,000 briefs | $1.01 (Rs 91) | $0.19 (Rs 17) | nothing |
| Separates confirmed, unclear and missing | 0 of 30 | 30 of 30 | 30 of 30 |
| Briefs that state a feature the client never mentioned | 25 of 30 (mean 2.8 per brief) | 1 of 30 (mean 0.1 per brief) | 0 of 30 (mean 0.0 per brief) |
| Briefs that state a number the client never gave | 11 of 30 (mean 0.9 per brief) | 0 of 30 (mean 0.0 per brief) | 0 of 30 (mean 0.0 per brief) |
| Briefs that set a schedule the client never gave | 11 of 30 | 0 of 30 | 0 of 30 |
| Quoted phrases really in the request / not in it | 4 / 7 | 62 / 0 | 58 / 0 |
| Shows two readings of the size | 0 of 30 | 23 of 30 | 23 of 30 |
| Briefs with client questions (median count) | 26 of 30 (7) | 30 of 30 (8) | 30 of 30 (8) |
| Length, median words | 807 | 556 | 568 |

## How each measure is counted

- **Time** is wall-clock per brief on the machine running the script, including the network call. Rules-only time is the mean of 200 runs.
- **Cost** is tokens used multiplied by the published price for this model ($0.1 per million input tokens, $0.5 per million output tokens). Rupees use an assumed Rs 90 per dollar.
- A line counts as a **claim** unless the text itself marks it as open: it says "to be confirmed", "TBD", "assumption", "estimate", "not specified", has a [placeholder], or is a question. The same rule is applied to all three columns.
- **Feature never mentioned**: a claim line names one of 17 common website features (list in the script) and the request does not.
- **Number never given**: a claim line contains a price, or a number of weeks, days, months, pages, hours, rounds or percent, and that number is not in the request.
- **Schedule never given**: a claim line sets weeks, phases or a timeline, and the request has no number of days or weeks.
- **Quoted phrases**: text in quotation marks on claim lines, 8 characters or longer, checked against the request.

## What this does not show

- These are counts by pattern, not a human judgement of quality. A plain AI brief is often well written; the point measured here is how much of it the client never said.
- Added features and numbers in a plain brief can be useful suggestions. They are counted because they are written as part of the brief, not marked as open.
- OnionFork also shows hour figures. They are labelled as estimates on screen and in the copied text, so the rule above does not count them; they are not measurements.
- One model and 30 requests. A different model or prompt would give different baseline numbers.
