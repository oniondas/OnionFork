import { describe, expect, it } from 'vitest'
import { find, mask } from '../src/engine/text'
import { lock } from '../src/engine/quotelock'

const req = 'Call me on +91 98765 43210 or mail ravi.k@shop.in. Need it by 10-12-2026, budget Rs 1,50,000.'

describe('mask', () => {
  it('hides phone numbers and emails, keeps length and spaces', () => {
    const m = mask(req)
    expect(m).toHaveLength(req.length)
    expect(m).not.toContain('98765')
    expect(m).not.toContain('ravi.k@shop.in')
    expect(m).toContain('Call me on ••• ••••• ••••• or mail ••••••••••••••.')
    expect(m.indexOf(' or mail')).toBe(req.indexOf(' or mail'))
  })
  it('leaves dates, prices and short numbers alone', () => {
    const m = mask(req)
    expect(m).toContain('10-12-2026')
    expect(m).toContain('Rs 1,50,000')
    expect(mask('5 pages, 3 revisions, call 2025')).toBe('5 pages, 3 revisions, call 2025')
  })
  it('maps a quote copied from the masked text back to the original words', () => {
    const quote = mask(req).slice(0, 26)
    const span = find(req, quote)
    expect(span).not.toBeNull()
    expect(req.slice(span!.start, span!.end)).toBe('Call me on +91 98765 43210')
  })
  it('quote-lock shows the original words, never the dots', () => {
    const decisions = [{ id: 'deadline', label: 'Deadline', question: '', why: '' }]
    const { items } = lock(req, decisions, [{ id: 'deadline', status: 'stated', quote: 'Need it by 10-12-2026' }])
    expect(items[0].status).toBe('confirmed')
    expect(items[0].quote).toBe('Need it by 10-12-2026')
  })
})
