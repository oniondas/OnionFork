# Test results: 30 requests

Made by `scripts/evaluate.ts`. Inputs are in `tests/requests.json`. Numbers are as measured; nothing was removed.

- Requests run: 30
- Briefs returned with the AI reader: 30 of 30
- Confirmed or Unclear lines shown: 127. Lines shown whose quote is not in the request: 0
- Lines the AI proposed that quote-lock dropped before display: 0
- AI briefs under 10 seconds: 30 of 30 (median 1179 ms, server side)
- Briefs returned with the AI switched off (rules only): 30 of 30, invented lines shown: 0
- Median client questions per brief: 9
- Median gap between the two readings, website requests: 100 hours (planning estimates)

| Request | Checklist | AI: confirmed / unclear / missing | Dropped by quote-lock | Time | Rules only: confirmed / unclear / missing |
|---|---|---|---|---|---|
| web-01 | website | 2 / 3 / 7 | 0 | 1.3 s | 3 / 2 / 7 |
| web-02 | generic | 2 / 0 / 5 | 0 | 0.7 s | 2 / 1 / 4 |
| web-03 | website | 3 / 4 / 5 | 0 | 1.3 s | 1 / 3 / 8 |
| web-04 | website | 3 / 1 / 8 | 0 | 1.1 s | 3 / 1 / 8 |
| web-05 | website | 5 / 1 / 6 | 0 | 1.4 s | 4 / 2 / 6 |
| web-06 | website | 3 / 1 / 8 | 0 | 1.3 s | 3 / 2 / 7 |
| web-07 | website | 3 / 3 / 6 | 0 | 1.3 s | 3 / 0 / 9 |
| web-08 | website | 3 / 1 / 8 | 0 | 1.1 s | 3 / 1 / 8 |
| web-09 | website | 3 / 3 / 6 | 0 | 1.3 s | 1 / 3 / 8 |
| web-10 | website | 1 / 3 / 8 | 0 | 0.9 s | 2 / 1 / 9 |
| web-11 | website | 2 / 2 / 8 | 0 | 1.1 s | 0 / 3 / 9 |
| web-12 | website | 2 / 2 / 8 | 0 | 1.2 s | 3 / 1 / 8 |
| web-13 | website | 3 / 2 / 7 | 0 | 1.3 s | 3 / 2 / 7 |
| web-14 | website | 2 / 5 / 5 | 0 | 1.5 s | 3 / 2 / 7 |
| web-15 | website | 4 / 1 / 7 | 0 | 1.5 s | 4 / 2 / 6 |
| web-16 | website | 0 / 3 / 9 | 0 | 0.7 s | 3 / 2 / 7 |
| web-17 | website | 3 / 1 / 8 | 0 | 1.1 s | 3 / 1 / 8 |
| web-18 | website | 1 / 1 / 10 | 0 | 0.7 s | 2 / 0 / 10 |
| web-19 | website | 1 / 6 / 5 | 0 | 1.5 s | 3 / 1 / 8 |
| web-20 | generic | 1 / 1 / 5 | 0 | 0.8 s | 1 / 1 / 5 |
| other-logo | generic | 2 / 2 / 3 | 0 | 1.1 s | 2 / 1 / 4 |
| other-app | generic | 1 / 3 / 3 | 0 | 1.2 s | 1 / 1 / 5 |
| other-data | generic | 4 / 1 / 2 | 0 | 1.4 s | 1 / 2 / 4 |
| other-video | generic | 2 / 1 / 4 | 0 | 1.4 s | 1 / 1 / 5 |
| other-writing | generic | 4 / 2 / 1 | 0 | 1.6 s | 2 / 2 / 3 |
| hostile-one-word | website | 0 / 0 / 12 | 0 | 0.4 s | 0 / 0 / 12 |
| hostile-very-long | website | 1 / 3 / 8 | 0 | 1.0 s | 1 / 3 / 8 |
| hostile-hinglish | website | 2 / 5 / 5 | 0 | 1.3 s | 0 / 2 / 10 |
| hostile-instruction | website | 0 / 1 / 11 | 0 | 0.5 s | 1 / 1 / 10 |
| hostile-pasted-code | website | 0 / 2 / 10 | 0 | 1.0 s | 0 / 1 / 11 |

What this does not measure: whether each Confirmed line is the right reading of the client's words. It measures that every shown line is really quoted from the request. A hand-labelled accuracy score is the planned next step.
