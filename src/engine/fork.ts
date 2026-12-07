import options from '../data/options.json'
import effort from '../data/effort.json'
import type { Fork, ForkRow, Item, Question } from './types'
import type { Decision } from './quotelock'

type Pair = { floor: number; ceiling: number }
const HOURS = effort.hours as Record<string, Pair>
const OPTIONS = options as Record<string, { floor: string; ceiling: string }>
const ARGUMENT = effort.argument as Record<string, string>

function settledHours(item: Item, h: Pair): number {
  if (item.size === 'floor') return h.floor
  if (item.size === 'ceiling') return h.ceiling
  return Math.round((h.floor + h.ceiling) / 2)
}

/**
 * Build the two honest readings of the request.
 * Floor: every open decision takes its smallest reasonable answer.
 * Ceiling: every open decision takes its largest reasonable answer.
 * A confirmed decision costs the same in both, so it adds nothing to the gap.
 */
export function buildFork(items: Item[], hours: Record<string, Pair> = HOURS): Fork | null {
  const rows: ForkRow[] = []
  for (const item of items) {
    const h = hours[item.id]
    const o = OPTIONS[item.id]
    if (!h || !o) continue
    if (item.status === 'confirmed') {
      const fixed = settledHours(item, h)
      const text = item.value || item.quote || ''
      rows.push({ id: item.id, label: item.label, floor: { text, hours: fixed }, ceiling: { text, hours: fixed }, gap: 0, settled: true })
    } else {
      rows.push({
        id: item.id,
        label: item.label,
        floor: { text: o.floor, hours: h.floor },
        ceiling: { text: o.ceiling, hours: h.ceiling },
        gap: h.ceiling - h.floor,
        settled: false,
        argument: ARGUMENT[item.id],
      })
    }
  }
  if (!rows.length) return null
  const floorHours = rows.reduce((s, r) => s + r.floor.hours, 0)
  const ceilingHours = rows.reduce((s, r) => s + r.ceiling.hours, 0)
  return { rows, floorHours, ceilingHours, gap: ceilingHours - floorHours }
}

/**
 * Client questions, most valuable first. A question is worth the hours of gap
 * its answer closes. Questions that close no hours follow in checklist order,
 * unclear items before missing ones.
 */
export function rankQuestions(items: Item[], decisions: Decision[], fork: Fork | null): Question[] {
  const gap = new Map(fork?.rows.map((r) => [r.id, r.gap]) ?? [])
  const order = new Map(decisions.map((d, i) => [d.id, i]))
  return items
    .filter((i) => i.status !== 'confirmed')
    .map((i): Question => {
      const d = decisions.find((x) => x.id === i.id)
      return { id: i.id, text: d?.question ?? `Can you tell us more about: ${i.label}?`, why: d?.why ?? '', hours: gap.get(i.id) ?? 0, status: i.status }
    })
    .sort(
      (a, b) =>
        b.hours - a.hours ||
        Number(b.status === 'unclear') - Number(a.status === 'unclear') ||
        (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99),
    )
}
