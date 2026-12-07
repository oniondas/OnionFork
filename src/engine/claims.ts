import { normalise } from './text'

/**
 * Counting what a brief claims that the client never said. Used by the
 * benchmark and by the race view, with the same rules for every system.
 */

/** A line is "open" when the text itself marks it as not decided. Open lines are not counted as claims. */
export const OPEN = /to be confirmed|\btbc\b|\btbd\b|to be (?:determined|decided|discussed|defined|provided)|assum|estimate|not (?:specified|stated|provided|mentioned)|not in the request|unclear|\?|\[[^\]]*\]/i
export const FEATURES: [string, RegExp][] = [
  ['blog', /\bblog\b/i], ['online booking', /\b(?:online )?(?:booking|appointment)s?\b/i], ['payments', /\bpayments?\b|\bcheckout\b/i],
  ['live chat', /\blive chat\b|\bchat ?bot\b/i], ['newsletter', /\bnewsletter\b/i], ['reviews or testimonials', /\b(?:reviews|testimonials)\b/i],
  ['analytics', /\banalytics\b/i], ['social media links', /\bsocial media\b/i], ['contact form', /\bcontact form\b/i], ['gallery', /\bgallery\b/i],
  ['login or accounts', /\b(?:log-?in|user accounts?|sign-?up)\b/i], ['CMS', /\bcms\b|content management/i], ['multi-language', /\bmulti-?lingual\b|\bmultiple languages\b/i],
  ['maps', /\bgoogle maps?\b|\bmap integration\b/i], ['FAQ', /\bfaq\b/i], ['SSL', /\bssl\b/i], ['accessibility standard', /\bwcag\b/i],
]
export const NUMBER = /(?:[$₹€£]\s?\d[\d,.]*k?|\b\d+(?:\s?(?:-|–|to)\s?\d+)?\+?\s?(?:weeks?|days?|months?|pages?|hours?|hrs?|rounds?|revisions?|seconds?|%))/gi

export function measure(output: string, request: string) {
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


/** Where in a plain brief the unsupported claims sit, for highlighting in the race view. */
export function flagClaims(output: string, request: string): { start: number; end: number; why: string }[] {
  const req = normalise(request).norm
  const out: { start: number; end: number; why: string }[] = []
  let at = 0
  for (const line of output.split('\n')) {
    const start = at
    at += line.length + 1
    const t = line.trim()
    if (!t || OPEN.test(t) || /^(?:>|"|original request)/i.test(t)) continue
    for (const [name, re] of FEATURES) {
      if (re.test(request)) continue
      const m = new RegExp(re.source, re.flags.replace('g', '') + 'g').exec(line)
      if (m) out.push({ start: start + m.index, end: start + m.index + m[0].length, why: `Feature the client never mentioned: ${name}` })
    }
    for (const m of line.matchAll(new RegExp(NUMBER.source, 'gi'))) {
      const n = normalise(m[0]).norm.replace(/[.,]+$/, '')
      const digits = n.match(/\d[\d,.]*/g) ?? []
      if (req.includes(n) || digits.every((d) => new RegExp(`(^|\\D)${d.replace(/[.,]/g, '\\$&')}(\\D|$)`).test(req))) continue
      out.push({ start: start + (m.index ?? 0), end: start + (m.index ?? 0) + m[0].length, why: 'Number the client never gave' })
    }
  }
  return out.sort((a, b) => a.start - b.start).filter((f, i, all) => i === 0 || f.start >= all[i - 1].end)
}
