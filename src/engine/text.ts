import type { Span } from './types'

const MAP: Record<string, string> = {
  '‘': "'", '’': "'", '‚': "'", '′': "'", '`': "'",
  '“': '"', '”': '"', '„': '"', '″': '"',
  '–': '-', '—': '-', '−': '-', '‑': '-',
  ' ': ' ', '…': '...',
}

/**
 * Normalise text for matching: lower case, straight quotes, plain dashes,
 * every run of white space as one space. Returns the normalised text and,
 * for each normalised character, the index of the original character it came from.
 */
export function normalise(text: string): { norm: string; map: number[] } {
  let norm = ''
  const map: number[] = []
  let lastSpace = true
  for (let i = 0; i < text.length; i++) {
    const ch = MAP[text[i]] ?? text[i]
    if (/\s/.test(ch)) {
      if (!lastSpace) {
        norm += ' '
        map.push(i)
        lastSpace = true
      }
      continue
    }
    for (const c of ch.toLowerCase()) {
      norm += c
      map.push(i)
    }
    lastSpace = false
  }
  if (norm.endsWith(' ')) {
    norm = norm.slice(0, -1)
    map.pop()
  }
  return { norm, map }
}

/** Strip wrapping quote marks, ellipses and end punctuation that models add around a quote. */
export function cleanQuote(quote: string): string {
  let q = quote.trim()
  for (let i = 0; i < 3; i++) {
    q = q
      .replace(/^(\.\.\.|\u2026)+|(\.\.\.|\u2026)+$/g, '')
      .replace(/^["'\u201C\u201D\u2018\u2019]+|["'\u201C\u201D\u2018\u2019]+$/g, '')
      .trim()
  }
  return q
}

/**
 * Find a quote in the request. Returns where it sits in the ORIGINAL text,
 * or null when the request does not contain it. This is the whole of quote-lock:
 * the position is computed here, never taken from a model.
 */
export function locate(request: string, quote: string): Span | null {
  const q = normalise(cleanQuote(quote)).norm
  if (q.length < 2) return null
  const { norm, map } = normalise(request)
  const at = norm.indexOf(q)
  if (at < 0) return null
  return { start: map[at], end: map[at + q.length - 1] + 1 }
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g
const PHONE = /\+?\d[\d\s().-]{8,}\d/g

/**
 * Hide email addresses and phone numbers before the request leaves the browser.
 * Every masked character becomes "•" and spaces are kept, so the masked text has
 * exactly the same length and positions as the original. A quote the model
 * copies from the masked text therefore still maps back to the original.
 * A phone number needs 10 or more digits, so dates and prices are left alone.
 */
export function mask(text: string): string {
  const hide = (m: string) => m.replace(/\S/g, '•')
  return text
    .replace(EMAIL, hide)
    .replace(PHONE, (m) => ((m.match(/\d/g)?.length ?? 0) >= 10 ? hide(m) : m))
}

/** Locate a quote in the request, or in its masked form when the model saw that. */
export function find(request: string, quote: string): Span | null {
  return locate(request, quote) ?? locate(mask(request), quote)
}
