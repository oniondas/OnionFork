import checklist from '../data/checklist.json'
import type { Brief, Item, RawFinding } from './types'
import { lock, type Decision } from './quotelock'
import { findVague } from './vague'
import { buildFork, rankQuestions } from './fork'
import { rulesExtract } from './rules'
import { normalise } from './text'

type TypeDef = { label: string; detect: string[]; decisions: Decision[] }
const TYPES = checklist as Record<string, TypeDef>

/** Pick the checklist for a request. Anything that is not clearly a website gets the general one. */
export function detectType(request: string): string {
  const { norm } = normalise(request)
  for (const [key, def] of Object.entries(TYPES)) {
    if (def.detect.some((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(norm))) return key
  }
  return 'generic'
}

export function decisionsFor(type: string): Decision[] {
  return (TYPES[type] ?? TYPES.generic).decisions
}

/** Everything after extraction is plain code: the same findings always give the same brief. */
export function derive(brief: Pick<Brief, 'items' | 'type'>) {
  const decisions = decisionsFor(brief.type)
  const fork = buildFork(brief.items)
  const questions = rankQuestions(brief.items, decisions, fork)
  return { fork, questions }
}

function deliverablesFrom(items: Item[], brief: ReturnType<typeof derive>) {
  if (brief.fork) {
    return brief.fork.rows.map((r) =>
      r.settled
        ? { text: `${r.label}: ${r.floor.text}`, done: false, tbc: false }
        : { text: `${r.label}: to be confirmed. Smallest reading: ${r.floor.text}. Largest reading: ${r.ceiling.text}.`, done: false, tbc: true },
    )
  }
  return items
    .filter((i) => i.id === 'outcome' || i.id === 'deliverables')
    .map((i) => ({ text: i.status === 'missing' ? `${i.label}: to be confirmed` : `${i.label}: ${i.value || i.quote}`, done: false, tbc: i.status !== 'confirmed' }))
}

/** Assemble a brief from a request and raw findings. Findings may come from the AI or be left out. */
export function makeBrief(request: string, findings?: RawFinding[]): Brief {
  const type = detectType(request)
  const decisions = decisionsFor(type)
  const source = findings ? 'ai' : 'rules'
  const raw = findings ?? rulesExtract(request, decisions.map((d) => d.id))
  const { items, rejected } = lock(request, decisions, raw)
  const derived = derive({ items, type })
  return {
    request,
    type,
    typeLabel: (TYPES[type] ?? TYPES.generic).label,
    source,
    items,
    vague: findVague(request),
    rejected,
    ...derived,
    deliverables: deliverablesFrom(items, derived),
  }
}
