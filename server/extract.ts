import { MAX_CHARS, SYSTEM, decisionIds, parseReply, userMessage, type Finding } from '../src/engine/reader.js'

export { MAX_CHARS, parseReply }
export type { Finding }

/**
 * The one place an AI model is used. It reads the request against the fixed
 * checklist and returns raw findings. It decides nothing else: the browser
 * checks every quote against the request (quote-lock) before showing it.
 */

const MODEL = 'claude-haiku-5-5'
const ATTEMPT_MS = 9000

export interface Usage {
  input: number
  output: number
}

async function ask(request: string, type: string, apiKey: string): Promise<{ text: string; usage: Usage }> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ATTEMPT_MS)
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        // The task is reading, not reasoning: extended thinking only added seconds and, on long requests, used up the reply.
        thinking: { type: 'disabled' },
        system: SYSTEM,
        messages: [{ role: 'user', content: userMessage(request, type) }],
      }),
    })
    if (!res.ok) throw new Error(`model service answered ${res.status}`)
    const body = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } }
    return {
      text: (body.content ?? []).map((c) => c.text ?? '').join(''),
      usage: { input: body.usage?.input_tokens ?? 0, output: body.usage?.output_tokens ?? 0 },
    }
  } finally {
    clearTimeout(timer)
  }
}

/** One call, checked, with one retry. Throws when both attempts fail; the caller then uses the rules. */
export async function extract(request: string, type: string, apiKey: string): Promise<{ findings: Finding[]; attempts: number; usage: Usage }> {
  const ids = decisionIds(type)
  let lastError = 'no reply'
  const usage: Usage = { input: 0, output: 0 }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const reply = await ask(request, type, apiKey)
      usage.input += reply.usage.input
      usage.output += reply.usage.output
      const findings = parseReply(reply.text, ids)
      if (findings) return { findings, attempts: attempt, usage }
      lastError = 'reply was not valid JSON'
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
  }
  throw new Error(lastError)
}

// Limits. Kept in memory, so they hold per running copy of the function:
// good enough to stop a runaway loop or a casual abuser, and the key itself
// carries a hard spend limit set in the provider's console.
const PER_MINUTE = 8
const PER_DAY = 80
const ALL_PER_DAY = 1500
const seen = new Map<string, number[]>()
let day = ''
let total = 0

export function allow(who: string, now = Date.now()): boolean {
  const today = new Date(now).toISOString().slice(0, 10)
  if (today !== day) {
    day = today
    total = 0
    seen.clear()
  }
  if (total >= ALL_PER_DAY) return false
  const times = (seen.get(who) ?? []).filter((t) => now - t < 86_400_000)
  if (times.length >= PER_DAY || times.filter((t) => now - t < 60_000).length >= PER_MINUTE) return false
  times.push(now)
  seen.set(who, times)
  total++
  return true
}

export interface Reply {
  status: number
  body: Record<string, unknown>
}

/** The whole request handler, free of any hosting detail so it can be tested and run locally. */
export async function handle(input: unknown, who: string, apiKey: string | undefined): Promise<Reply> {
  const { request, type } = (input ?? {}) as { request?: unknown; type?: unknown }
  if (typeof request !== 'string' || !request.trim()) return { status: 400, body: { error: 'Send the request text.' } }
  if (request.length > MAX_CHARS) return { status: 413, body: { error: `The request is longer than ${MAX_CHARS} characters.` } }
  if (!apiKey) return { status: 503, body: { error: 'No model key is set on the server.' } }
  if (!allow(who)) return { status: 429, body: { error: 'Too many requests for now.' } }
  const started = Date.now()
  try {
    const { findings, attempts, usage } = await extract(request, typeof type === 'string' ? type : 'generic', apiKey)
    return { status: 200, body: { findings, attempts, usage, ms: Date.now() - started, model: MODEL } }
  } catch (e) {
    return { status: 502, body: { error: 'The model did not give a usable answer.', detail: e instanceof Error ? e.message : '' } }
  }
}
