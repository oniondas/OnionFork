import type { RawFinding } from './engine/types'

/**
 * Pull complete finding objects out of a JSON reply that is still arriving.
 * The reply looks like {"findings":[{...},{...}]}; each object is handed over
 * as soon as its closing brace arrives.
 */
export class FindingStream {
  private text = ''
  private pos = -1
  private onFinding: (f: RawFinding) => void
  constructor(onFinding: (f: RawFinding) => void) {
    this.onFinding = onFinding
  }

  push(chunk: string) {
    this.text += chunk
    if (this.pos < 0) {
      const m = /"findings"\s*:\s*\[/.exec(this.text)
      if (!m) return
      this.pos = m.index + m[0].length
    }
    for (;;) {
      const open = this.text.indexOf('{', this.pos)
      if (open < 0) return
      let depth = 0
      let inStr = false
      let end = -1
      for (let i = open; i < this.text.length; i++) {
        const c = this.text[i]
        if (inStr) {
          if (c === '\\') i++
          else if (c === '"') inStr = false
        } else if (c === '"') inStr = true
        else if (c === '{') depth++
        else if (c === '}' && --depth === 0) {
          end = i
          break
        }
      }
      if (end < 0) return
      try {
        this.onFinding(JSON.parse(this.text.slice(open, end + 1)))
      } catch {
        /* skip a malformed object */
      }
      this.pos = end + 1
    }
  }
}

/** Ask the server for a streamed reading. Resolves with every finding seen, or null if the stream could not start. */
export async function streamModel(request: string, type: string, onFinding: (f: RawFinding) => void): Promise<RawFinding[] | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 15000)
  const all: RawFinding[] = []
  try {
    const res = await fetch('/api/brief', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ request, type, stream: true }),
      signal: ctrl.signal,
    })
    if (!res.ok || !res.body) return null
    const parser = new FindingStream((f) => (all.push(f), onFinding(f)))
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parser.push(dec.decode(value, { stream: true }))
    }
    return all
  } catch {
    return all.length ? all : null
  } finally {
    clearTimeout(timer)
  }
}

/** Stream plain text from the server (used for the race view's plain AI brief). Returns false if it could not start. */
export async function streamText(body: object, onText: (all: string) => void, signal?: AbortSignal): Promise<boolean | 'busy'> {
  try {
    const res = await fetch('/api/brief', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, stream: true }), signal })
    if (res.status === 429) return 'busy'
    if (!res.ok || !res.body) return false
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let all = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      all += dec.decode(value, { stream: true })
      onText(all)
    }
    return true
  } catch {
    return false
  }
}
