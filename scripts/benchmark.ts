// Head-to-head benchmark on the 30 requests in tests/requests.json.
//   A. Baseline: the same model given the plain prompt "Write a project brief for this client request".
//   B. OnionFork with the AI reader.
//   C. OnionFork with the AI switched off (rules only).
// Every measure below is computed by code with the same rule for all three, so anyone can rerun it:
//   ANTHROPIC_API_KEY=... npx tsx scripts/benchmark.ts
// Writes tests/benchmark.json, tests/BENCHMARK.md and the raw baseline briefs in tests/baseline-briefs.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { handle } from '../server/extract.ts'
import { detectType, makeBrief } from '../src/engine/brief.ts'
import { briefText } from '../src/engine/format.ts'
import { normalise } from '../src/engine/text.ts'
import type { RawFinding } from '../src/engine/types.ts'

const KEY = process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key ?? ''
const MODEL = 'claude-haiku-5-5'
// Prices in US dollars per million tokens, as published for prompts under 100K tokens. Change here if they change.
const PRICE = { input: 0.1, output: 0.5 }
const RUPEES_PER_DOLLAR = 90 // assumed round figure, only for the rupee column
const BASELINE_PROMPT = 'Write a project brief for this client request:\n\n'

const set = JSON.parse(readFileSync(new URL('../tests/requests.json', import.meta.url), 'utf8')).requests as { id: string; kind: string; text: string }[]
const cost = (u: { input: number; output: number }) => (u.input * PRICE.input + u.output * PRICE.output) / 1e6
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : 0 }
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)

// ---- measures, identical for every system -------------------------------------------------
/** A line is "open" when the text itself marks it as not decided. Open lines are not counted as claims. */
const OPEN = /to be confirmed|\btbc\b|\btbd\b|to be (?:determined|decided|discussed|defined|provided)|assum|estimate|not (?:specified|stated|provided|mentioned)|not in the request|unclear|\?|\[[^\]]*\]/i
const FEATURES: [string, RegExp][] = [
  ['blog', /\bblog\b/i], ['online booking', /\b(?:online )?(?:booking|appointment)s?\b/i], ['payments', /\bpayments?\b|\bcheckout\b/i],
  ['live chat', /\blive chat\b|\bchat ?bot\b/i], ['newsletter', /\bnewsletter\b/i], ['reviews or testimonials', /\b(?:reviews|testimonials)\b/i],
  ['analytics', /\banalytics\b/i], ['social media links', /\bsocial media\b/i], ['contact form', /\bcontact form\b/i], ['gallery', /\bgallery\b/i],
  ['login or accounts', /\b(?:log-?in|user accounts?|sign-?up)\b/i], ['CMS', /\bcms\b|content management/i], ['multi-language', /\bmulti-?lingual\b|\bmultiple languages\b/i],
  ['maps', /\bgoogle maps?\b|\bmap integration\b/i], ['FAQ', /\bfaq\b/i], ['SSL', /\bssl\b/i], ['accessibility standard', /\bwcag\b/i],
]
const NUMBER = /(?:[$₹€£]\s?\d[\d,.]*k?|\b\d+(?:\s?(?:-|–|to)\s?\d+)?\+?\s?(?:weeks?|days?|months?|pages?|hours?|hrs?|rounds?|revisions?|seconds?|%))/gi

function measure(output: string, request: string) {
  const req = normalise(request).norm
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean)
  const claims = lines.filter((l) => !OPEN.test(l) && !/^(?:>|"|original request)/i.test(l))
  const body = claims.join('\n')
  const addedFeatures = FEATURES.filter(([, re]) => re.test(body) && !re.test(request)).map(([n]) => n)
  const inventedNumbers = [...new Set((body.match(NUMBER) ?? []).map((m) => normalise(m).norm.replace(/[.,]+$/, '')))].filter((m) => {
    const digits = m.match(/\d[\d,.]*/g) ?? []
    return !req.includes(m) && !digits.every((d) => new RegExp(`(^|\\D)${d.replace(/[.,]/g, '\\$&')}(\\D|$)`).test(req))
  })
  const quoted = [...body.matchAll(/["“]([^"“”\n]{8,200})["”]/g)].map((m) => m[1])
  const realQuotes = quoted.filter((q) => req.includes(normalise(q).norm)).length
  return {
    words: output.split(/\s+/).filter(Boolean).length,
    separatesStatus: /confirmed/i.test(output) && /unclear|ambiguous|needs clarification/i.test(output) && /missing|not (?:specified|stated|provided)/i.test(output),
    addedFeatures: addedFeatures.length,
    addedFeatureNames: addedFeatures,
    inventedNumbers: inventedNumbers.length,
    inventedNumberList: inventedNumbers.slice(0, 12),
    statesSchedule: /\b(?:week|phase|day)s? \d|\b\d+(?:\s?-\s?\d+)? (?:weeks?|business days|working days)\b|timeline:/i.test(body) && !/\b\d+ ?(?:weeks?|days?)\b/i.test(request),
    questions: lines.filter((l) => /\?\s*$/.test(l)).length,
    quotesFromRequest: realQuotes,
    quotesNotInRequest: quoted.length - realQuotes,
    twoReadings: /smallest (?:honest )?reading|largest (?:honest )?reading/i.test(output),
  }
}

// ---- A. baseline ---------------------------------------------------------------------------
async function baseline(text: string) {
  const t0 = performance.now()
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 6000, messages: [{ role: 'user', content: BASELINE_PROMPT + text }] }),
  })
  const body = (await res.json()) as { content?: { text?: string }[]; usage?: { input_tokens: number; output_tokens: number }; stop_reason?: string }
  if (!res.ok) throw new Error(JSON.stringify(body).slice(0, 200))
  return { ms: Math.round(performance.now() - t0), output: (body.content ?? []).map((c) => c.text ?? '').join(''), usage: { input: body.usage?.input_tokens ?? 0, output: body.usage?.output_tokens ?? 0 }, stop: body.stop_reason }
}

const cacheFile = new URL('../tests/baseline-briefs.json', import.meta.url)
const cache: Record<string, Awaited<ReturnType<typeof baseline>>> = existsSync(cacheFile) && !process.argv.includes('--fresh') ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {}
const todo = set.filter((r) => !cache[r.id])
for (let i = 0; i < todo.length; i += 5) {
  await Promise.all(todo.slice(i, i + 5).map(async (r) => { try { cache[r.id] = await baseline(r.text) } catch (e) { console.log('baseline failed', r.id, String(e)) } }))
  console.log('baseline', Math.min(i + 5, todo.length), 'of', todo.length)
}
writeFileSync(cacheFile, JSON.stringify(cache, null, 1))

// ---- B and C. OnionFork ---------------------------------------------------------------------
const rows = []
for (const r of set) {
  const type = detectType(r.text)
  const t0 = performance.now()
  const out = await handle({ request: r.text, type }, `bench-${r.id}`, KEY)
  const aiBrief = out.status === 200 ? makeBrief(r.text, out.body.findings as RawFinding[]) : null
  const aiMs = Math.round(performance.now() - t0)
  // rules only: time 200 runs, report the mean of one
  const t1 = performance.now()
  let rulesBrief = makeBrief(r.text)
  for (let k = 0; k < 199; k++) rulesBrief = makeBrief(r.text)
  const rulesMs = (performance.now() - t1) / 200
  const b = cache[r.id]
  rows.push({
    id: r.id, kind: r.kind,
    baseline: b ? { ms: b.ms, usage: b.usage, usd: cost(b.usage), cutOff: b.stop === 'max_tokens', ...measure(b.output, r.text) } : null,
    ai: aiBrief ? { ms: aiMs, usage: out.body.usage as { input: number; output: number }, usd: cost(out.body.usage as { input: number; output: number }), ...measure(briefText(aiBrief), r.text), unclearOrMissing: aiBrief.items.filter((i) => i.status !== 'confirmed').length, droppedByQuoteLock: aiBrief.rejected.length } : null,
    rules: { ms: rulesMs, usage: { input: 0, output: 0 }, usd: 0, ...measure(briefText(rulesBrief), r.text), unclearOrMissing: rulesBrief.items.filter((i) => i.status !== 'confirmed').length },
  })
}

type Sys = 'baseline' | 'ai' | 'rules'
const col = (s: Sys) => rows.map((r) => r[s]).filter(Boolean) as NonNullable<(typeof rows)[number]['baseline']>[]
const summary = Object.fromEntries((['baseline', 'ai', 'rules'] as Sys[]).map((s) => {
  const c = col(s)
  return [s, {
    briefs: c.length,
    p50ms: pct(c.map((x) => x.ms), 50), p95ms: pct(c.map((x) => x.ms), 95), maxMs: Math.max(...c.map((x) => x.ms)),
    meanInputTokens: Math.round(mean(c.map((x) => x.usage.input))), meanOutputTokens: Math.round(mean(c.map((x) => x.usage.output))),
    usdPerBrief: mean(c.map((x) => x.usd)), rupeesPerBrief: mean(c.map((x) => x.usd)) * RUPEES_PER_DOLLAR, usdPer1000: mean(c.map((x) => x.usd)) * 1000,
    separatesStatus: c.filter((x) => x.separatesStatus).length,
    briefsWithAddedFeatures: c.filter((x) => x.addedFeatures > 0).length, meanAddedFeatures: mean(c.map((x) => x.addedFeatures)),
    briefsWithInventedNumbers: c.filter((x) => x.inventedNumbers > 0).length, meanInventedNumbers: mean(c.map((x) => x.inventedNumbers)),
    briefsStatingSchedule: c.filter((x) => x.statesSchedule).length,
    briefsWithQuestions: c.filter((x) => x.questions > 0).length, medianQuestions: pct(c.map((x) => x.questions), 50),
    quotesFromRequest: c.reduce((n, x) => n + x.quotesFromRequest, 0), quotesNotInRequest: c.reduce((n, x) => n + x.quotesNotInRequest, 0),
    twoReadings: c.filter((x) => x.twoReadings).length, medianWords: pct(c.map((x) => x.words), 50),
  }]
})) as Record<Sys, Record<string, number>>

writeFileSync(new URL('../tests/benchmark.json', import.meta.url), JSON.stringify({ model: MODEL, price: PRICE, rupeesPerDollar: RUPEES_PER_DOLLAR, baselinePrompt: BASELINE_PROMPT, summary, rows }, null, 1))
const f = (n: number, d = 1) => n.toFixed(d)
const ms = (n: number) => (n < 10 ? `${f(n, 2)} ms` : n < 1000 ? `${Math.round(n)} ms` : `${f(n / 1000)} s`)
const S = summary
const row = (label: string, g: (s: Record<string, number>) => string) => `| ${label} | ${g(S.baseline)} | ${g(S.ai)} | ${g(S.rules)} |`
const md = [
  '# Benchmark: OnionFork against a plain AI brief', '',
  `Same 30 requests (\`tests/requests.json\`), same model (\`${MODEL}\`). The baseline is the model given only: "${BASELINE_PROMPT.trim()}" followed by the request, with default settings. Made by \`scripts/benchmark.ts\`; raw baseline briefs are in \`tests/baseline-briefs.json\`.`, '',
  '| Measure | Plain AI brief | OnionFork (AI reader) | OnionFork (rules only, no AI) |', '|---|---|---|---|',
  row('Briefs returned', (s) => `${s.briefs} of 30`),
  row('Time, median (p50)', (s) => ms(s.p50ms)), row('Time, p95', (s) => ms(s.p95ms)), row('Time, slowest', (s) => ms(s.maxMs)),
  row('Tokens per brief, in / out (mean)', (s) => `${s.meanInputTokens} / ${s.meanOutputTokens}`),
  row('Cost per brief', (s) => (s.usdPerBrief ? `$${f(s.usdPerBrief, 5)} (Rs ${f(s.rupeesPerBrief, 3)})` : 'nothing')),
  row('Cost per 1,000 briefs', (s) => (s.usdPer1000 ? `$${f(s.usdPer1000, 2)} (Rs ${Math.round(s.usdPer1000 * RUPEES_PER_DOLLAR)})` : 'nothing')),
  row('Separates confirmed, unclear and missing', (s) => `${s.separatesStatus} of ${s.briefs}`),
  row('Briefs that state a feature the client never mentioned', (s) => `${s.briefsWithAddedFeatures} of ${s.briefs} (mean ${f(s.meanAddedFeatures)} per brief)`),
  row('Briefs that state a number the client never gave', (s) => `${s.briefsWithInventedNumbers} of ${s.briefs} (mean ${f(s.meanInventedNumbers)} per brief)`),
  row('Briefs that set a schedule the client never gave', (s) => `${s.briefsStatingSchedule} of ${s.briefs}`),
  row('Quoted phrases really in the request / not in it', (s) => `${s.quotesFromRequest} / ${s.quotesNotInRequest}`),
  row('Shows two readings of the size', (s) => `${s.twoReadings} of ${s.briefs}`),
  row('Briefs with client questions (median count)', (s) => `${s.briefsWithQuestions} of ${s.briefs} (${s.medianQuestions})`),
  row('Length, median words', (s) => `${s.medianWords}`), '',
  '## How each measure is counted', '',
  '- **Time** is wall-clock per brief on the machine running the script, including the network call. Rules-only time is the mean of 200 runs.',
  `- **Cost** is tokens used multiplied by the published price for this model ($${PRICE.input} per million input tokens, $${PRICE.output} per million output tokens). Rupees use an assumed Rs ${RUPEES_PER_DOLLAR} per dollar.`,
  '- A line counts as a **claim** unless the text itself marks it as open: it says "to be confirmed", "TBD", "assumption", "estimate", "not specified", has a [placeholder], or is a question. The same rule is applied to all three columns.',
  '- **Feature never mentioned**: a claim line names one of 17 common website features (list in the script) and the request does not.',
  '- **Number never given**: a claim line contains a price, or a number of weeks, days, months, pages, hours, rounds or percent, and that number is not in the request.',
  '- **Schedule never given**: a claim line sets weeks, phases or a timeline, and the request has no number of days or weeks.',
  '- **Quoted phrases**: text in quotation marks on claim lines, 8 characters or longer, checked against the request.', '',
  '## What this does not show', '',
  '- These are counts by pattern, not a human judgement of quality. A plain AI brief is often well written; the point measured here is how much of it the client never said.',
  '- Added features and numbers in a plain brief can be useful suggestions. They are counted because they are written as part of the brief, not marked as open.',
  '- OnionFork also shows hour figures. They are labelled as estimates on screen and in the copied text, so the rule above does not count them; they are not measurements.',
  '- One model and 30 requests. A different model or prompt would give different baseline numbers.',
].join('\n')
writeFileSync(new URL('../tests/BENCHMARK.md', import.meta.url), md + '\n')
console.log(md.split('\n').slice(4, 20).join('\n'))
