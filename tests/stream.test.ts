import { describe, expect, it } from 'vitest'
import { FindingStream } from '../src/stream'

describe('FindingStream', () => {
  const reply = '{"findings":[{"id":"look","status":"vague","quote":"a {brace} and \\"quote\\""},{"id":"seo","status":"vague","quote":"will need SEO"}]}'
  it('hands over each finding once it is complete, whatever the chunk size', () => {
    for (const size of [1, 3, 7, 50, 1000]) {
      const got: string[] = []
      const s = new FindingStream((f) => got.push(f.id))
      for (let i = 0; i < reply.length; i += size) s.push(reply.slice(i, i + size))
      expect(got).toEqual(['look', 'seo'])
    }
  })
  it('waits for the closing brace', () => {
    const got: string[] = []
    const s = new FindingStream((f) => got.push(f.id))
    s.push('{"findings":[{"id":"look","status":"va')
    expect(got).toEqual([])
    s.push('gue","quote":"x"}')
    expect(got).toEqual(['look'])
  })
  it('ignores text before the JSON', () => {
    const got: string[] = []
    new FindingStream((f) => got.push(f.id)).push('Here you go:\n```json\n{"findings":[{"id":"a","status":"absent"}]}\n```')
    expect(got).toEqual(['a'])
  })
})
