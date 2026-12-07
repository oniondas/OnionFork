// Runs the 30-request set end to end and writes tests/results.json and tests/RESULTS.md.
// Usage: ANTHROPIC_API_KEY=... npx tsx scripts/evaluate.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { handle } from '../server/extract.ts'
import { detectType, makeBrief } from '../src/engine/brief.ts'
import { locate } from '../src/engine/text.ts'
import type { Brief, RawFinding } from '../src/engine/types.ts'

const key = process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key
const set = JSON.parse(readFileSync(new URL('../tests/requests.json', import.meta.url), 'utf8')).requests as { id: string; kind: string; text: string }[]

/** Independent re-check: a Confirmed or Unclear line whose quote is not in the request is an invented line. */
function invented(b: Brief): number {
  return b.items.filter((i) => i.status !== 'missing' && (!i.quote || !locate(b.request, i.quote) || !b.request.includes(i.quote))).length
}
const count = (b: Brief, s: string) => b.items.filter((i) => i.status === s).length
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0

const rows = []
for (const r of set) {
  const type = detectType(r.text)
  const rules = makeBrief(r.text)
  let ai: Brief | null = null
  let ms = 0
  let error = ''
  if (key) {
    const out = await handle({ request: r.text, type }, `eval-${r.id}`, key)
    if (out.status === 200) {
      ai = makeBrief(r.text, out.body.findings as RawFinding[])
      ms = out.body.ms as number
    } else error = String(out.body.error)
  }
  const row = {
    id: r.id, kind: r.kind, type, chars: r.text.length,
    ai: ai && { ms, confirmed: count(ai, 'confirmed'), unclear: count(ai, 'unclear'), missing: count(ai, 'missing'), droppedByQuoteLock: ai.rejected.length, invented: invented(ai), questions: ai.questions.length, floor: ai.fork?.floorHours ?? null, ceiling: ai.fork?.ceilingHours ?? null },
    rules: { confirmed: count(rules, 'confirmed'), unclear: count(rules, 'unclear'), missing: count(rules, 'missing'), invented: invented(rules), questions: rules.questions.length, floor: rules.fork?.floorHours ?? null, ceiling: rules.fork?.ceilingHours ?? null },
    error,
  }
  rows.push(row)
  console.log(row.id, row.ai ? `${ms}ms c${row.ai.confirmed} u${row.ai.unclear} m${row.ai.missing} dropped ${row.ai.droppedByQuoteLock}` : `AI failed: ${error}`, '| rules', `c${row.rules.confirmed} u${row.rules.unclear} m${row.rules.missing}`)
}

const withAi = rows.filter((r) => r.ai)
const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0)
const summary = {
  requests: rows.length,
  aiBriefs: withAi.length,
  aiShownLines: sum((r) => (r.ai ? r.ai.confirmed + r.ai.unclear : 0)),
  aiInventedLinesShown: sum((r) => r.ai?.invented ?? 0),
  aiLinesDroppedByQuoteLock: sum((r) => r.ai?.droppedByQuoteLock ?? 0),
  aiUnder10s: withAi.filter((r) => r.ai!.ms < 10000).length,
  aiMedianMs: median(withAi.map((r) => r.ai!.ms)),
  rulesBriefs: rows.length,
  rulesInventedLinesShown: sum((r) => r.rules.invented),
  medianQuestions: median(withAi.map((r) => r.ai!.questions)),
  medianGapHoursWebsites: median(withAi.filter((r) => r.ai!.ceiling !== null).map((r) => r.ai!.ceiling! - r.ai!.floor!)),
}
writeFileSync(new URL('../tests/results.json', import.meta.url), JSON.stringify({ summary, rows }, null, 1))
const md = [
  '# Test results: 30 requests', '',
  'Made by `scripts/evaluate.ts`. Inputs are in `tests/requests.json`. Numbers are as measured; nothing was removed.', '',
  `- Requests run: ${summary.requests}`,
  `- Briefs returned with the AI reader: ${summary.aiBriefs} of ${summary.requests}`,
  `- Confirmed or Unclear lines shown: ${summary.aiShownLines}. Lines shown whose quote is not in the request: ${summary.aiInventedLinesShown}`,
  `- Lines the AI proposed that quote-lock dropped before display: ${summary.aiLinesDroppedByQuoteLock}`,
  `- AI briefs under 10 seconds: ${summary.aiUnder10s} of ${summary.aiBriefs} (median ${summary.aiMedianMs} ms, server side)`,
  `- Briefs returned with the AI switched off (rules only): ${summary.rulesBriefs} of ${summary.requests}, invented lines shown: ${summary.rulesInventedLinesShown}`,
  `- Median client questions per brief: ${summary.medianQuestions}`,
  `- Median gap between the two readings, website requests: ${summary.medianGapHoursWebsites} hours (planning estimates)`, '',
  '| Request | Checklist | AI: confirmed / unclear / missing | Dropped by quote-lock | Time | Rules only: confirmed / unclear / missing |',
  '|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.id} | ${r.type} | ${r.ai ? `${r.ai.confirmed} / ${r.ai.unclear} / ${r.ai.missing}` : `failed: ${r.error}`} | ${r.ai?.droppedByQuoteLock ?? ''} | ${r.ai ? `${(r.ai.ms / 1000).toFixed(1)} s` : ''} | ${r.rules.confirmed} / ${r.rules.unclear} / ${r.rules.missing} |`),
  '',
  'What this does not measure: whether each Confirmed line is the right reading of the client\'s words. It measures that every shown line is really quoted from the request. A hand-labelled accuracy score is the planned next step.',
].join('\n')
writeFileSync(new URL('../tests/RESULTS.md', import.meta.url), md + '\n')
console.log(summary)
