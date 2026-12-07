import type { RawFinding, Size } from './types'

interface Rule {
  /** a specific statement: the decision is made */
  stated?: RegExp[]
  /** the topic is touched but not decided */
  vague?: RegExp[]
  size?: (match: string) => Size | undefined
}

const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)'
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'

const RULES: Record<string, Rule> = {
  work_type: {
    stated: [/design(?:ed)? and (?:build|built|develop(?:ed)?|code[d]?)/i, /design only|mock-?ups? only|only (?:the )?(?:design|mock-?ups?)|figma (?:design|file)s? only/i, /\b(?:develop(?:ed|er|ment)?|built?|cod(?:e|ed|ing)|wordpress|shopify|webflow|wix|squarespace|html|react|next\.?js|laravel|php)\b/i],
    vague: [/\b(?:design(?:ed|er)?|redesign(?:ed)?|ma(?:k|d)e|create[d]?|revamp(?:ed)?|new (?:web)?site)\b/i],
    size: (m) => (/only/i.test(m) ? 'floor' : /design/i.test(m) && !/and/i.test(m) ? undefined : 'ceiling'),
  },
  pages: {
    stated: [new RegExp(`\\b${NUM}(?:\\s*(?:-|to)\\s*\\d+)?[- ]?pages?\\b`, 'i'), /\b(?:landing page|one[- ]pager)\b/i, /pages?\s*(?::|such as|like|including)\s*[a-z]+(?:\s*,\s*[a-z ]+)+/i],
    vague: [/\bpages?\b/i],
    size: (m) => {
      const n = /landing|one|single|\b1\b/i.test(m) ? 1 : parseInt(m.replace(/\D+/g, ' ').trim().split(' ').pop() ?? '', 10)
      if (!n) return 'middle'
      return n <= 2 ? 'floor' : n >= 7 ? 'ceiling' : 'middle'
    },
  },
  features: {
    stated: [/\b(?:contact form|booking|appointments?|online payments?|payment gateway|checkout|shopping cart|e-?commerce|log-?in|sign-?up|member(?:ship)? area|blog|gallery|portfolio|live chat|chat ?bot|google maps?|reviews|testimonials|newsletter|search bar|multi-?lingual|dashboard|admin panel|status track(?:er|ing)|calculator|quote form)\b/i],
    vague: [/\b(?:features?|functionalit(?:y|ies)|functions)\b/i],
    size: (m) => (/contact form|google map|gallery|testimonials/i.test(m) ? 'floor' : /e-?commerce|checkout|cart|dashboard|admin|member|payment|track/i.test(m) ? 'ceiling' : 'middle'),
  },
  look: {
    stated: [/\b(?:like|similar to|inspired by|same as|reference[sd]?:?)\s+(?:https?:\/\/|www\.)\S+/i, /\b(?:https?:\/\/|www\.)\S+/i, /brand (?:guide(?:line)?s?|book|colou?rs)|style ?guide|#[0-9a-f]{6}\b|figma (?:file|design|link)/i],
    vague: [/\b(?:modern|clean|sleek|minimal(?:ist|istic)?|elegant|stylish|beautiful|attractive|eye[- ]catching|visually appealing|stunning|professional(?:[- ]looking)?|premium|creative|unique|look(?:s|ing)?|style|theme|colou?rs?|branding)\b/i],
    size: (m) => (/figma|brand|style ?guide|#/i.test(m) ? 'floor' : 'middle'),
  },
  seo: {
    stated: [/\b(?:keyword research|on[- ]page seo|off[- ]page seo|technical seo|local seo|google (?:my )?business|backlinks?|basic seo|meta (?:tags|titles?|descriptions?)|no seo)\b/i],
    vague: [/\b(?:seo|search engines?|rank(?:ing|ed)? (?:on|in) google|google rank(?:ing)?|found on google)\b/i],
    size: (m) => (/basic|meta|no seo/i.test(m) ? 'floor' : /keyword|backlink|off/i.test(m) ? 'ceiling' : 'middle'),
  },
  content: {
    stated: [/\b(?:i|we)(?: will|'ll| can| shall)? (?:provide|supply|send|share|give)(?: you)?(?: all)?(?: the| our)? (?:content|text|copy|images|photos|pictures|material)/i, /\b(?:content|text|copy|photos|images) (?:is|are|will be) (?:ready|provided|supplied|available)/i, /\b(?:write|writing|create|need)(?: all)?(?: the)? (?:content|copy|text)\b|copy-?writ(?:ing|er)|content writ(?:ing|er)/i],
    vague: [/\b(?:content|copy|text|photos|images|pictures|videos)\b/i],
    size: (m) => (/provide|supply|send|share|give|ready|provided|supplied|available/i.test(m) ? 'floor' : 'ceiling'),
  },
  hosting: {
    stated: [/\b(?:i|we)(?: already)? (?:have|own|bought|purchased)(?: a| the| our)? (?:domain|hosting|server)/i, /\b(?:need|require|set ?up|buy|purchase|arrange)(?: a| the)? (?:domain|hosting)/i, /\b(?:hosted (?:on|with|at)|godaddy|hostinger|bluehost|namecheap|siteground|aws|vercel|netlify|cpanel)\b/i],
    vague: [/\b(?:domain|hosting|hosted|server|go live|launch(?:ed)?)\b/i],
    size: (m) => (/have|own|bought|purchased|hosted/i.test(m) ? 'floor' : 'ceiling'),
  },
  deadline: {
    stated: [new RegExp(`\\b(?:by|before|on|until)\\s+(?:(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}|${MONTH}\\s+\\d{1,2}|${DAY}|(?:the )?end of (?:the )?(?:week|month|${MONTH})|next (?:week|month|${DAY})|tomorrow|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?)`, 'i'), new RegExp(`\\b(?:within|in|under)\\s+${NUM}\\s+(?:hours?|days?|weeks?|months?)\\b`, 'i'), new RegExp(`\\b${NUM}[- ](?:days?|weeks?|months?)\\b(?: deadline| timeline| turnaround)?`, 'i')],
    vague: [/\b(?:asap|as soon as possible|urgent(?:ly)?|soon|quick(?:ly)?|immediately|deadline|timeline|time ?frame|fast turnaround)\b/i],
  },
  budget: {
    stated: [/(?:[$₹€£]|\brs\.?|\binr|\busd)\s?\d[\d,.]*\s?k?(?:\s?(?:-|to)\s?(?:[$₹€£])?\d[\d,.]*\s?k?)?/i, /\b\d[\d,.]*\s?k?\s?(?:usd|inr|rupees|dollars|euros|pounds|rs)\b/i, /\b(?:fixed price|hourly rate) of \S+/i],
    vague: [/\b(?:budget|cheap|affordable|low[- ]cost|reasonable (?:price|rate)|price|quote|cost)\b/i],
  },
  revisions: {
    stated: [new RegExp(`\\b(?:${NUM}|unlimited)\\s+(?:rounds?(?: of (?:revisions?|changes|feedback))?|revisions?)\\b`, 'i'), /\b(?:final approval|sign[- ]off) (?:by|from) \S+/i],
    vague: [/\b(?:revisions?|changes|feedback|iterations?|sign[- ]off|approval)\b/i],
  },
  assets: {
    stated: [/\blogo (?:is |has been )?(?:already )?(?:designed|ready|done|made|available|provided)|\b(?:i|we)(?: already)? have(?: a| our| the)? (?:logo|brand|branding|photos|old (?:web)?site|existing (?:web)?site)/i, /\b(?:need|require|create|design)(?: a| the)?(?: new)? logo\b/i, /\b(?:existing|current|old) (?:web)?site\b/i],
    vague: [/\b(?:logo|brand(?:ing)?|assets)\b/i],
  },
  upkeep: {
    stated: [/\b(?:monthly|ongoing|\d+ (?:months?|years?)(?: of)?) (?:maintenance|support|updates)|no (?:maintenance|support) (?:needed|required)|(?:i|we) will (?:update|maintain) (?:it|the site)/i],
    vague: [/\b(?:maintenance|maintain|support|updates?|long[- ]term|ongoing)\b/i],
  },
  outcome: {
    vague: [/\b(?:need|want|looking for|require)[^.!?\n]{4,80}/i],
  },
  deliverables: {
    stated: [/\b(?:deliver(?:ables?)?|files?|format)s?[^.!?\n]{0,30}\b(?:pdf|png|svg|jpe?g|psd|ai|figma|docx?|xlsx?|csv|mp4|apk|source (?:code|files?)|zip)\b/i, /\b(?:pdf|png|svg|psd|figma|docx|xlsx|csv|mp4|apk|source (?:code|files?))\b/i],
    vague: [/\b(?:deliver(?:ables?|y)?|files?|format|hand ?over)\b/i],
  },
}

/** Widen a match to the clause it sits in, so the quote reads as the client's own phrase. */
function clause(text: string, start: number, end: number): string {
  let a = start
  let b = end
  while (a > 0 && !/[.!?\n;]/.test(text[a - 1]) && start - a < 60) a--
  while (b < text.length && !/[.!?\n;]/.test(text[b]) && b - end < 60) b++
  if (a > 0 && start - a >= 60) while (a < start && !/\s/.test(text[a - 1])) a++
  if (b < text.length && b - end >= 60) while (b > end && !/\s/.test(text[b])) b--
  return text.slice(a, b).trim()
}

/**
 * The extractor that needs no AI. It reads the request with fixed patterns,
 * so the same request always gives the same findings. It is the fallback when
 * the AI call fails, and it works with no network at all.
 */
export function rulesExtract(request: string, ids: string[]): RawFinding[] {
  return ids.map((id): RawFinding => {
    const rule = RULES[id]
    if (!rule) return { id, status: 'absent' }
    for (const re of rule.stated ?? []) {
      const m = re.exec(request)
      if (m) return { id, status: 'stated', quote: clause(request, m.index, m.index + m[0].length), value: m[0].trim(), size: rule.size?.(m[0]) }
    }
    for (const re of rule.vague ?? []) {
      const m = re.exec(request)
      if (m) return { id, status: 'vague', quote: clause(request, m.index, m.index + m[0].length) }
    }
    return { id, status: 'absent' }
  })
}
