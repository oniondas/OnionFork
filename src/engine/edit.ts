import effort from '../data/effort.json'
import type { Brief } from './types'
import { decisionsFor, deliverablesFrom } from './brief'
import { buildFork, rankQuestions } from './fork'

/**
 * Recompute everything that follows from the items after an edit, and keep
 * what the person typed: edited or added questions and deliverables stay,
 * removed ones stay removed, ticked boxes stay ticked.
 */
export function rederive(b: Brief): Brief {
  const hours = { ...(effort.hours as Record<string, { floor: number; ceiling: number }>), ...(b.hours ?? {}) }
  const fork = buildFork(b.items, hours)
  const removed = new Set(b.removed ?? [])
  const oldQ = new Map(b.questions.map((q) => [q.id, q]))
  const questions = [
    ...rankQuestions(b.items, decisionsFor(b.type), fork)
      .filter((q) => !removed.has(`q:${q.id}`))
      .map((q) => (oldQ.get(q.id)?.edited ? { ...q, text: oldQ.get(q.id)!.text, edited: true } : q)),
    ...b.questions.filter((q) => q.custom),
  ]
  const fresh = new Map(deliverablesFrom(b.items, fork).map((d) => [d.id, d]))
  const deliverables = b.deliverables.map((d) => {
    const f = fresh.get(d.id)
    fresh.delete(d.id)
    return d.custom || d.edited || !f ? d : { ...f, done: d.done }
  })
  for (const f of fresh.values()) if (!removed.has(`d:${f.id}`)) deliverables.push(f)
  return { ...b, fork, questions, deliverables }
}
