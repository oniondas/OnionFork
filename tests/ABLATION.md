# Cost ablation: cheaper prompts, same accuracy?

Shounak asked for the lowest possible cost without losing accuracy, and for out-of-the-box token tricks. Each trick was tried on the same 30 requests with claude-haiku-5-5 and scored against reference labels. Made by `scripts/ablation.ts`; raw numbers in `tests/ablation.json`.

**Reference labels** come from a larger model (claude-opus-5-5) reading each request with the full instructions (`tests/reference-labels.json`). They are not hand labels, so "agreement" means agreement with a stronger reader, not truth.

| Variant | Agreement with reference (all decisions) | Confirmed lines that the reference also confirms | Reference confirmations found | Tokens in / out | Cost per 1,000 briefs | Time, median |
|---|---|---|---|---|---|---|
| A. JSON with copied quotes (current) | 81.8% | 88% | 73% | 890 / 207 | $0.192 (Rs 17) | 1.22 s |
| G. Same instructions, quotes kept, compact lines, no summary | 79.7% | 84% | 69% | 852 / 133 | $0.152 (Rs 14) | 0.93 s |
| D. As B, rules settle what they can first | 76.6% | 69% | 85% | 636 / 84 | $0.105 (Rs 9) | 0.91 s |
| B. Piece numbers, coded lines | 75.1% | 78% | 55% | 655 / 117 | $0.124 (Rs 11) | 0.89 s |
| C. As B, instructions in Chinese | 76.0% | 75% | 61% | 661 / 95 | $0.114 (Rs 10) | 0.88 s |
| E. As B, instructions marked for caching | 76.0% | 75% | 59% | 655 / 97 | $0.114 (Rs 10) | 0.86 s |
| F. Piece numbers, coded lines, full instructions | 64.6% | 79% | 52% | 759 / 127 | $0.139 (Rs 13) | 1.01 s |

Instruction length alone: current 504 tokens, coded English 218, coded Chinese 226, compact 466.

## What we learned

- **Chinese instructions did not save tokens.** The coded instructions came to 226 tokens in Chinese against 218 in English on this model's tokenizer, and the reply is codes either way. No gain, so not used.
- **Prompt caching did nothing here.** The instructions are below the shortest prompt the API will cache, so no cached tokens were read (cache reads: 0). Not used.
- **Answering with piece numbers instead of quotes** (B) cut cost by about a third and made invention impossible by construction, but agreement fell by about 6 points and confirmations were missed. Not used as the default.
- **Letting the built-in rules settle decisions first** (D) was the cheapest at about 45% less, but rules-made confirmations were less precise (69 to 74% against 88%), and agreement varied between runs (77% and 81%). Not used.
- **Compact lines that keep the quoted words** (G) saved about 20% with a small accuracy drop that is within run-to-run noise. A candidate, not yet switched.
- Run-to-run noise: the current format scored 81.5% and 81.8% on two runs.

## Decision

Keep the current format. It is the most accurate, and it already costs about $0.19 (Rs 17) per 1,000 briefs. The best trick saves about Rs 8 per 1,000 briefs, too little to give up accuracy for. The real cost levers are elsewhere and already built:

1. **Rules only: Rs 0.** The built-in reader needs no AI and answers in under a millisecond.
2. **Your own account: Rs 0 to the host.** With Connect OpenRouter, the reading is billed to the person's own key.
3. **Smallest capable model.** Haiku is the smallest Claude model; thinking is switched off, which also cut time from 4.3 s to 1.2 s.
