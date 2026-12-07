import type { Span } from './types'

/**
 * Split a request into short numbered pieces (clauses). The model answers with
 * piece numbers instead of copying words, and the quote is rebuilt here from the
 * request itself, so a quote can never be invented and the reply is a few tokens.
 */
export function segments(request: string): { n: number; text: string; span: Span }[] {
  const out: { n: number; text: string; span: Span }[] = []
  const re = /[^.!?;:\n,()]+[.!?;:,)]*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(request))) {
    const raw = m[0]
    const lead = raw.length - raw.trimStart().length
    const text = raw.trim()
    if (!/[\p{L}\p{N}]/u.test(text)) continue
    const start = m.index + lead
    out.push({ n: out.length + 1, text, span: { start, end: start + text.length } })
  }
  return out
}

/** The request as the model sees it in compact mode: one numbered piece per line. */
export function numbered(request: string): string {
  return segments(request)
    .map((s) => `${s.n}|${s.text}`)
    .join('\n')
}

/** Rebuild the quote for a run of pieces, as the exact text of the request between them. */
export function quoteFor(request: string, nums: number[]): { quote: string; span: Span } | null {
  const segs = segments(request)
  const picked = nums.map((n) => segs[n - 1]).filter(Boolean)
  if (!picked.length) return null
  const start = Math.min(...picked.map((s) => s.span.start))
  const end = Math.max(...picked.map((s) => s.span.end))
  // only a single unbroken stretch counts as one quote
  if (end - start > picked.reduce((n, s) => n + (s.span.end - s.span.start), 0) + 6 * picked.length) return null
  return { quote: request.slice(start, end), span: { start, end } }
}
