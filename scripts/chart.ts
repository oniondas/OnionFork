/**
 * Draws docs/benchmark.svg from tests/benchmark.json, so the chart can never
 * disagree with the measured numbers. Run: npx tsx scripts/chart.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'

const b = JSON.parse(readFileSync('tests/benchmark.json', 'utf8')).summary
const INK = '#111', MUTE = '#8a8a8a', LINE = '#d8d8d8', ACC = '#a3195b'
const FONT = 'Inter, Helvetica, Arial, sans-serif'

type Bar = { label: string; value: number; text: string; us?: boolean }
type Panel = { title: string; note: string; bars: Bar[]; max: number }

const panels: Panel[] = [
  {
    title: 'Time per brief, median',
    note: 'seconds, lower is better',
    max: b.baseline.p50ms / 1000,
    bars: [
      { label: 'Plain AI brief', value: b.baseline.p50ms / 1000, text: `${(b.baseline.p50ms / 1000).toFixed(1)} s` },
      { label: 'OnionFork, AI', value: b.ai.p50ms / 1000, text: `${(b.ai.p50ms / 1000).toFixed(1)} s`, us: true },
      { label: 'OnionFork, rules', value: b.rules.p50ms / 1000, text: `${b.rules.p50ms.toFixed(2)} ms`, us: true },
    ],
  },
  {
    title: 'Cost per 1,000 briefs',
    note: 'rupees, lower is better',
    max: b.baseline.rupeesPerBrief * 1000,
    bars: [
      { label: 'Plain AI brief', value: b.baseline.rupeesPerBrief * 1000, text: `Rs ${Math.round(b.baseline.rupeesPerBrief * 1000)}` },
      { label: 'OnionFork, AI', value: b.ai.rupeesPerBrief * 1000, text: `Rs ${Math.round(b.ai.rupeesPerBrief * 1000)}`, us: true },
      { label: 'OnionFork, rules', value: 0, text: 'free', us: true },
    ],
  },
  {
    title: 'Briefs that add an unasked feature',
    note: 'out of 30, lower is better',
    max: 30,
    bars: [
      { label: 'Plain AI brief', value: b.baseline.briefsWithAddedFeatures, text: `${b.baseline.briefsWithAddedFeatures} of 30` },
      { label: 'OnionFork, AI', value: b.ai.briefsWithAddedFeatures, text: `${b.ai.briefsWithAddedFeatures} of 30`, us: true },
      { label: 'OnionFork, rules', value: b.rules.briefsWithAddedFeatures, text: `${b.rules.briefsWithAddedFeatures} of 30`, us: true },
    ],
  },
]

const W = 900, PW = 280, GAP = 30, TOP = 64, BAR = 26, ROW = 46, LABEL = 112
const H = TOP + 3 * ROW + 46
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">\n<rect width="${W}" height="${H}" fill="#fff"/>\n`
panels.forEach((p, i) => {
  const x0 = 10 + i * (PW + GAP)
  const track = PW - LABEL - 4
  svg += `<text x="${x0}" y="24" font-size="15" font-weight="700" fill="${INK}">${esc(p.title)}</text>\n`
  svg += `<text x="${x0}" y="42" font-size="11.5" fill="${MUTE}">${esc(p.note)}</text>\n`
  p.bars.forEach((bar, j) => {
    const y = TOP + j * ROW
    const w = Math.max(bar.value > 0 ? 3 : 0, (bar.value / p.max) * track)
    svg += `<text x="${x0}" y="${y + 17}" font-size="11.5" fill="${bar.us ? INK : MUTE}">${esc(bar.label)}</text>\n`
    svg += `<line x1="${x0 + LABEL}" y1="${y + BAR / 2}" x2="${x0 + LABEL + track}" y2="${y + BAR / 2}" stroke="${LINE}"/>\n`
    if (w > 0) svg += `<rect x="${x0 + LABEL}" y="${y}" width="${w.toFixed(1)}" height="${BAR}" rx="2" fill="${bar.us ? ACC : INK}"/>\n`
    const inside = w > 70
    svg += `<text x="${(inside ? x0 + LABEL + w - 6 : x0 + LABEL + w + 6).toFixed(1)}" y="${y + 17}" font-size="12" font-weight="600" text-anchor="${inside ? 'end' : 'start'}" fill="${inside ? '#fff' : INK}">${esc(bar.text)}</text>\n`
  })
})
svg += `<text x="10" y="${H - 12}" font-size="11" fill="${MUTE}">Same 30 requests, same model (claude-haiku-5-5). Counted by code: scripts/benchmark.ts. Raw outputs: tests/baseline-briefs.json.</text>\n</svg>\n`
writeFileSync('docs/benchmark.svg', svg)
console.log('docs/benchmark.svg', svg.length, 'bytes')
