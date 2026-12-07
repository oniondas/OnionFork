import type { Item, RawFinding, Rejection } from './types'
import { locate } from './text'

export interface Decision {
  id: string
  label: string
  question: string
  why: string
}

/**
 * Turn raw findings into brief items under one rule:
 * nothing is Confirmed or Unclear unless its quote is found in the request.
 * A finding that fails becomes Missing and is recorded as rejected.
 * A decision with no finding at all is Missing. Unknown ids are dropped.
 */
export function lock(
  request: string,
  decisions: Decision[],
  findings: RawFinding[],
): { items: Item[]; rejected: Rejection[] } {
  const rejected: Rejection[] = []
  const byId = new Map<string, RawFinding>()
  for (const f of findings) {
    if (f && typeof f.id === 'string' && !byId.has(f.id)) byId.set(f.id, f)
  }
  const items = decisions.map((d): Item => {
    const f = byId.get(d.id)
    const missing: Item = { id: d.id, label: d.label, status: 'missing', value: '' }
    if (!f || f.status === 'absent' || (f.status !== 'stated' && f.status !== 'vague')) return missing
    const quote = typeof f.quote === 'string' ? f.quote : ''
    const span = quote ? locate(request, quote) : null
    if (!span) {
      rejected.push({
        id: d.id,
        quote,
        reason: quote ? 'These words are not in the request.' : 'No quote was given.',
      })
      return missing
    }
    return {
      id: d.id,
      label: d.label,
      status: f.status === 'stated' ? 'confirmed' : 'unclear',
      quote: request.slice(span.start, span.end),
      span,
      value: typeof f.value === 'string' ? f.value.slice(0, 200) : '',
      size: f.size === 'floor' || f.size === 'ceiling' || f.size === 'middle' ? f.size : undefined,
    }
  })
  return { items, rejected }
}
