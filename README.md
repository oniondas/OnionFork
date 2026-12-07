# OnionFork

Paste a vague project request. Get an editable brief that separates what the client **confirmed**, what is **unclear** and what is **missing**, shows the two honest sizes the project could be, and lists the questions to ask first.

Built for the We Code Coders CodeElitePune hackathon, Round 2, problem statement BriefReady. Team onion (solo: Shounak Das).

Build window: Monday 7 December 2026, 10:00 IST to Thursday 10 December 2026, 10:00 IST. Every file in this repository was written inside that window. The first commit is the empty project template.

**Live:** https://onionfork.vercel.app (no sign-in). Sample links: [1](https://onionfork.vercel.app/?sample=1), [2](https://onionfork.vercel.app/?sample=2), [3](https://onionfork.vercel.app/?sample=3).

![The brief screen](docs/brief.png)

## Why this, and not a prompt

Asking an AI model to "write a brief" is the obvious build. On the same model and the same 30 requests, that is what we measured against ([tests/BENCHMARK.md](tests/BENCHMARK.md)):

| | Plain AI brief | OnionFork |
|---|---|---|
| Writes in a feature the client never asked for | 25 of 30 | 1 of 30 |
| Quoted phrases that are not in the request | 7 | 0 (of 62) |
| Separates confirmed, unclear and missing | 0 of 30 | 30 of 30 |
| Time, median | 10.3 s | 1.1 s |
| Cost per 1,000 briefs | Rs 91 | Rs 17 (rules only: free) |

1. **The AI only points; code decides.** The model returns a status and a quote for each decision. Code keeps a line only if the quote is really in the request ([quote-lock](#the-two-algorithms-that-matter)), so a brief cannot put words in the client's mouth.
2. **Missing is decided by a fixed checklist,** not by asking a model what is missing. It does not change between runs.
3. **Vagueness becomes a number.** Each open decision gets a smallest and largest honest answer, so the same request reads as, for example, 17 hours or 147 hours. Client questions are ranked by the hours their answer settles. This is the "cone of uncertainty" from software estimation and value of information from decision theory, applied to one message.
4. **It still works with AI switched off,** with a rules reader in under 2 ms at no cost.
5. **You can watch it,** live: the reading streams with every quote checked as it arrives, and a race runs the plain AI brief beside it.

## Try it in 30 seconds

1. Open https://onionfork.vercel.app. There is no sign-in.
2. Click a sample request, or paste your own and press **Make the brief**.
3. Edit any line, tick deliverables, then press **Copy brief** or **Copy questions as a message**.

## Core workflow

| What the problem statement asks for | Where it is on the screen |
|---|---|
| Paste a vague request | First screen, one text box, three samples |
| Quoted request | Left column: the request as sent, with the client's words underlined where the brief relies on them |
| Confirmed, Unclear, Missing | Three groups. Every Confirmed and Unclear line shows the exact words it came from; click the quote to see it in the request |
| Vague-term flags | Shaded words in the request (131 terms in four groups) |
| To-be-confirmed fields | Every open line has a field that reads "To be confirmed" until you type the answer |
| Client questions, prioritised | Ordered by how many hours of uncertainty each answer settles |
| Deliverables checklist | Tick, edit, add, remove. Open points stay written as "to be confirmed" |
| Editable | Every line, status, hour figure, question and deliverable. Undo. Edits survive a reload |
| Copyable | Plain text, Markdown, or only the questions as a ready message |
| No login | Nothing to sign up for. The brief is kept in your browser only |
| Dark and light | Dark by default, with a light switch. Both keep readable contrast |

## Watch it read

While the request is read, the screen shows each finding the moment the AI writes it, with the code check's verdict next to it: found in the request (Confirmed or Unclear) or not in the request (dropped, shown struck out). The clock and timings are real; the reply is streamed from the model and checked in the browser as it arrives. **Replay the reading** plays the recorded timings again, four times slower, and says so on screen. In the bakery sample the model once quoted "we need a website ASAP"; the request says "need a website ASAP", so the line was dropped in front of the viewer.

## Race it against a plain AI brief

On any brief, **Race it against a plain AI brief** starts two real streams at the same moment, on the same model: one asked plainly to "write a project brief", one OnionFork. Features and numbers the client never gave are marked in the plain brief as they appear, and a result table compares time, invented features and numbers, and whether confirmed, unclear and missing are separated. It costs one extra AI call (about Rs 0.09). In a run on the bakery sample: plain brief 8.7 s with 4 features and 1 number the client never gave; OnionFork 1.1 s with none.

## The idea: two honest readings

Other tools turn a vague request into one confident brief, which means the tool has quietly made the client's decisions for them. OnionFork does not choose. For each decision the request leaves open it takes the smallest reasonable answer and the largest reasonable answer, and shows both totals. The sample repair-shop request reads as a 17-hour job or a 147-hour job. The difference between the two is exactly the list of things to ask, so the questions are ranked by the hours each one settles.

## How it works

```mermaid
flowchart LR
  subgraph B["Your browser"]
    P["Paste request"] --> M["Mask phones and emails<br/>(same length)"]
    SR["Stream reader<br/>one finding at a time"] --> QL["Quote-lock<br/>exact match or dropped"]
    R["Rules reader<br/>no AI, under 2 ms"] -.-> QL
    QL --> CK["Checklist<br/>Confirmed / Unclear / Missing<br/>+ vague words"]
    CK --> FK["Fork: Floor vs Ceiling hours<br/>+ ranked questions"]
    FK --> E["Edit, tick, copy<br/>brief and questions"]
  end
  subgraph S["Vercel function api/brief.ts"]
    F["Rate limit, 6,000 char cap<br/>9 s timeout, one retry"]
  end
  subgraph AI["Model"]
    H["Claude Haiku 5.5<br/>returns id, status, quote only"]
  end
  M --> F --> H -- "streamed findings" --> SR
  M -. "AI down, slow or busy" .-> R
  M -. "optional: your own OpenRouter key" .-> OR["OpenRouter"] -.-> SR
```

The model is the only AI step and it decides very little: for each checklist decision it returns a status and a quote. Everything after that is plain TypeScript in the browser, so the same findings always give the same brief.

1. **Checklist.** A fixed list of decisions for the project type (`src/data/checklist.json`). An empty slot is Missing. Nothing is added to fill it.
2. **Reading.** One call to an AI model returns, for each decision, whether the request states it, touches it vaguely, or says nothing, with a quote (`server/extract.ts`).
3. **Quote-lock.** Code checks that every quote is a real, unbroken piece of the request. A line that fails is dropped to Missing. The model cannot put words in the client's mouth, because positions are computed by code, never taken from the model (`src/engine/text.ts`, `src/engine/quotelock.ts`).
4. **Vague words.** A word list marks terms like "modern" or "ASAP" (`src/data/vague.json`).
5. **Fork.** Open decisions get a smallest and largest reading with hours (`src/data/options.json`, `src/data/effort.json`, `src/engine/fork.ts`).
6. **Questions.** Sorted by hours settled, then unclear before missing.

Steps 3 to 6 are plain TypeScript running in the browser. The same findings always give the same brief.

### The two algorithms that matter

**Quote-lock** (`src/engine/quotelock.ts`, `src/engine/text.ts`)

```text
for each decision d on the checklist:
    f = model finding for d                      # at most one per decision
    if no f, or f says "absent":       d is Missing
    span = find(normalise(request), normalise(f.quote))
           # lower case, straight quotes, one space; masked text has the same positions
    if span not found:                 d is Missing, and the dropped quote is shown struck out
    else:                              d is Confirmed (stated) or Unclear (vague)
                                       quote shown = request[span]  # the client's own characters, never the model's
```

**Fork and question ranking** (`src/engine/fork.ts`)

```text
for each decision d:
    if d is Confirmed:  floor(d) = ceiling(d) = hours for what was agreed   # gap 0
    else:               floor(d) = smallest honest answer, ceiling(d) = largest (src/data/effort.json)
Floor = sum floor(d)       Ceiling = sum ceiling(d)       e.g. 17 h vs 147 h for one real request

question value(d) = ceiling(d) - floor(d)      # hours the client's answer would settle
sort questions by value, then Unclear before Missing, then checklist order
```


## Reliability

- **If the AI call fails, is slow (12 seconds) or is rate-limited**, the page falls back to a rules-only reader (`src/engine/rules.ts`) and says so. A brief always appears.
- The model reply is validated; a bad reply gets one retry.
- Input is capped at 6,000 characters. The server limits calls per visitor and per day.
- Text in the request that tries to instruct the AI is treated as text. It is one of the test cases.
- Phone numbers and email addresses are masked in the browser before the request is sent to any AI (`mask` in `src/engine/text.ts`). The mask keeps every position, so quotes still map back to the original words.
- The API key exists only in the host's environment settings. Nothing about the request is stored on a server.

### Measured on 30 requests

20 real website job posts picked at random with a fixed seed, 5 posts of other kinds, 5 hostile inputs. Full table in [tests/RESULTS.md](tests/RESULTS.md); rerun with `npx tsx scripts/evaluate.ts`.

| Measure | Result |
|---|---|
| Briefs returned with the AI reader | 30 of 30 |
| Lines shown whose quote is not in the request | 0 of 127 |
| Briefs under 10 seconds | 30 of 30 (median 1.2 s on the server) |
| Briefs returned with the AI switched off | 30 of 30 |
| Unit tests | 46 passing (`npm test`) |

What this does not measure: whether each Confirmed line is the right reading of the client's words. It measures that every shown line is really quoted. A hand-labelled accuracy score is planned for Round 3.

A note on honesty: the first run of this set returned 29 of 30. One long request failed because the model spent its reply budget on thinking. Thinking is now switched off for this reading task, which also cut the median time from 4.3 s to 1.2 s.

## Benchmark against a plain AI brief

Same 30 requests, same model. The baseline is the model given only "Write a project brief for this client request:" and the request. Every row is counted by code with one rule for all three columns. Method, limits and raw outputs: [tests/BENCHMARK.md](tests/BENCHMARK.md). Rerun with `npx tsx scripts/benchmark.ts`.

![Benchmark: time, cost and unasked features, plain AI brief against OnionFork](docs/benchmark.svg)

The chart is drawn from `tests/benchmark.json` by `scripts/chart.ts`, so it cannot drift from the table.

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

In short: the plain brief takes about nine times longer, costs about five times more, and in 25 of 30 cases writes in at least one feature the client never asked for. The rules-only path costs nothing and answers in under a millisecond. These are pattern counts, not a human quality score, and a plain brief's additions can be useful suggestions; the difference is that OnionFork marks them as open instead of writing them in.

## Optional: use your own AI account

The default needs no sign-in. A person who prefers their own account can press **Connect OpenRouter** on the first screen (OpenRouter's sign-in, OAuth with PKCE) or paste an OpenRouter key. The key is kept only in that browser and sent only to openrouter.ai; the request then goes from the browser straight to OpenRouter and never passes through this project's server, so it costs the host nothing. If the account does not answer, the standard reader is used and the page says so. Code: `src/byok.ts`.

Tested so far: the call and reply handling, from Node with a no-charge model. The paid model path and the sign-in redirect need a hosted address and an account with credits, and are checked on the live link.

## Cost: what we tried and kept

Every token trick we could think of was measured, not assumed: instructions in Chinese, answering with piece numbers instead of quotes, letting rules settle decisions first, prompt caching, compact replies. Full table in [tests/ABLATION.md](tests/ABLATION.md). Chinese and caching saved nothing on this model, and the tricks that did save tokens cost accuracy. So the default stays the most accurate format at about Rs 17 per 1,000 briefs. Zero-cost paths are the built-in rules and the person's own AI account.

## Limits

- Hours are planning estimates for one freelancer, not measurements. They are shown as estimates and every figure is editable.
- Sizing works for website projects. Other kinds of work get a shorter general checklist with no hours.
- The rules-only reader is cruder than the AI reader, especially for languages other than English.

## Run it locally

```
git clone https://github.com/oniondas/OnionFork && cd OnionFork
npm install
cp .env.example .env    # optional: add a key; without it the rules-only reader is used
npm run dev
```

## Technology

React, TypeScript and Vite. The engine is plain TypeScript with four JSON data files. One serverless function on Vercel calls Claude Haiku 5.5. Tests with Vitest. No database, no accounts, no analytics.

## AI tools used

- Claude (Anthropic) was used to write the code and documents in this repository, under Shounak's direction.
- Claude Haiku 5.5 is the model the product calls at run time to read the request.

## Data and licences

- Test requests marked as job posts come from "Upwork Job Postings Dataset 2024 (50K records)" by asaniczka on Kaggle, licence ODC-By 1.0.
- Fonts: Bricolage Grotesque, Inter and Newsreader, all under the SIL Open Font License, via Fontsource.
