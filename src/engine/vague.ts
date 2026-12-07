import data from '../data/vague.json'
import type { VagueHit } from './types'
import { normalise } from './text'

const TERMS = Object.entries(data.groups)
  .flatMap(([group, g]) => g.terms.map((term) => ({ term, group, why: g.why })))
  .sort((a, b) => b.term.length - a.term.length)

const isWord = (c: string | undefined) => !!c && /[a-z0-9]/.test(c)

/** Find every vague word or phrase in the request. Longer phrases win over the words inside them. */
export function findVague(request: string): VagueHit[] {
  const { norm, map } = normalise(request)
  const taken = new Array<boolean>(norm.length).fill(false)
  const hits: VagueHit[] = []
  for (const t of TERMS) {
    let from = 0
    for (;;) {
      const at = norm.indexOf(t.term, from)
      if (at < 0) break
      from = at + 1
      const end = at + t.term.length
      if (isWord(norm[at - 1]) || isWord(norm[end])) continue
      if (taken.slice(at, end).some(Boolean)) continue
      for (let i = at; i < end; i++) taken[i] = true
      hits.push({ term: t.term, group: t.group, why: t.why, span: { start: map[at], end: map[end - 1] + 1 } })
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start)
}
