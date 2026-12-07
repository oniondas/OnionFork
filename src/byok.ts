import { SYSTEM, decisionIds, parseReply, userMessage, type Finding } from './engine/reader'

/**
 * Optional: use your own OpenRouter account. The key is created by OpenRouter's
 * sign-in (OAuth with PKCE) or pasted by the person, kept only in this browser,
 * and sent only to openrouter.ai. It never reaches OnionFork's server.
 */

const KEY = 'onionfork.openrouter.key'
const VERIFIER = 'onionfork.openrouter.verifier'
export const OWN_MODEL = 'anthropic/claude-haiku-5.5'

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function ownKey(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setOwnKey(key: string | null) {
  try {
    if (key) localStorage.setItem(KEY, key.trim())
    else localStorage.removeItem(KEY)
  } catch {
    /* storage can be off */
  }
}

/** Send the person to OpenRouter to approve a key for this site. */
export async function connectOpenRouter() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  sessionStorage.setItem(VERIFIER, verifier)
  const back = location.origin + location.pathname
  location.href = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(back)}&code_challenge=${challenge}&code_challenge_method=S256`
}

/** On return from OpenRouter, swap the one-time code for a key. Returns true when a key was stored. */
export async function finishConnect(): Promise<boolean | null> {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  const verifier = sessionStorage.getItem(VERIFIER)
  if (!code || !verifier) return null
  url.searchParams.delete('code')
  history.replaceState(null, '', url.pathname + url.search)
  sessionStorage.removeItem(VERIFIER)
  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    })
    const body = await res.json()
    if (!res.ok || typeof body?.key !== 'string') return false
    setOwnKey(body.key)
    return true
  } catch {
    return false
  }
}

/** The same reading step as the hosted function, sent from the browser on the person's own key. */
export async function askOwn(request: string, type: string, key: string, model?: string): Promise<{ findings: Finding[]; model: string } | null> {
  return askOne(request, type, key, model ?? OWN_MODEL)
}

async function askOne(request: string, type: string, key: string, model: string): Promise<{ findings: Finding[]; model: string } | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'x-title': 'OnionFork' },
      body: JSON.stringify({
        model,
        max_tokens: 1500,
        reasoning: { enabled: false },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: userMessage(request, type) },
        ],
      }),
    })
    if (!res.ok) return null
    const body = await res.json()
    const text = body?.choices?.[0]?.message?.content
    const findings = typeof text === 'string' ? parseReply(text, decisionIds(type)) : null
    return findings ? { findings, model } : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
