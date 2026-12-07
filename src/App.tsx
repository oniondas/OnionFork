import { useEffect, useMemo, useRef, useState } from 'react'
import type { Brief, Item, RawFinding, Size, Status, TraceEvent } from './engine/types'
import { decisionsFor } from './engine/brief'
import { rulesExtract } from './engine/rules'
import { find, mask } from './engine/text'
import { streamModel } from './stream'
import { Live, type LiveState } from './Live'
import { Race } from './Race'
import { detectType, makeBrief } from './engine/brief'
import { rederive } from './engine/edit'
import { briefText, questionsMessage } from './engine/format'
import { SAMPLES } from './samples'
import effort from './data/effort.json'
import { askOwn, connectOpenRouter, finishConnect, ownKey, setOwnKey } from './byok'

const MAX = 6000
const KEY = 'onionfork.brief.v1'
const STATUS: { id: Status; title: string; hint: string }[] = [
  { id: 'confirmed', title: 'Confirmed', hint: 'The client said it. Each line shows their exact words.' },
  { id: 'unclear', title: 'Unclear', hint: 'The client mentioned it but did not decide it.' },
  { id: 'missing', title: 'Missing', hint: 'The request says nothing about it. Nothing is guessed.' },
]

function load(): Brief | null {
  try {
    const raw = localStorage.getItem(KEY)
    const b = raw ? (JSON.parse(raw) as Brief) : null
    return b && typeof b.request === 'string' && Array.isArray(b.items) ? b : null
  } catch {
    return null
  }
}

/** The request with the client's quoted words and the vague words marked in place. */
function Marked({ brief, flash }: { brief: Brief; flash: string | null }) {
  const parts = useMemo(() => {
    const t = brief.request
    const tag: { c?: string; u?: string; v?: string }[] = Array.from({ length: t.length }, () => ({}))
    for (const i of brief.items) {
      if (!i.span || i.status === 'missing') continue
      for (let k = i.span.start; k < i.span.end && k < t.length; k++) tag[k][i.status === 'confirmed' ? 'c' : 'u'] = i.id
    }
    for (const v of brief.vague) for (let k = v.span.start; k < v.span.end && k < t.length; k++) tag[k].v = v.why
    const out: { text: string; c?: string; u?: string; v?: string }[] = []
    for (let k = 0; k < t.length; k++) {
      const last = out[out.length - 1]
      const g = tag[k]
      if (last && last.c === g.c && last.u === g.u && last.v === g.v) last.text += t[k]
      else out.push({ text: t[k], ...g })
    }
    return out
  }, [brief.request, brief.items, brief.vague])
  return (
    <p className="request-text">
      {parts.map((p, n) => {
        const id = p.c ?? p.u
        if (!id && !p.v) return <span key={n}>{p.text}</span>
        const cls = [p.c ? 'm-c' : '', p.u ? 'm-u' : '', p.v ? 'm-v' : '', id && id === flash ? 'flash' : ''].join(' ').trim()
        const title = [p.c ? 'Confirmed' : p.u ? 'Unclear' : '', p.v ? `Vague word. ${p.v}` : ''].filter(Boolean).join('. ')
        return (
          <mark key={n} className={cls} data-item={id} title={title}>
            {p.text}
          </mark>
        )
      })}
    </p>
  )
}

export default function App() {
  const [text, setText] = useState('')
  const [brief, setBriefRaw] = useState<Brief | null>(load)
  const [past, setPast] = useState<Brief[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  const [flash, setFlash] = useState<string | null>(null)
  const [own, setOwn] = useState<string | null>(ownKey)
  const [pasting, setPasting] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('onionfork.theme') ?? 'dark'
    } catch {
      return 'dark'
    }
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('onionfork.theme', theme)
    } catch {
      /* fine */
    }
  }, [theme])
  const aiPill = own ? (
    <span className="ai-pill on">
      <span className="dot" aria-hidden="true" /> Your AI connected{' '}
      <button className="link quiet" onClick={() => (setOwnKey(null), setOwn(null))}>
        Disconnect
      </button>
    </span>
  ) : (
    <button className="ai-pill" onClick={() => connectOpenRouter()}>
      <span className="dot" aria-hidden="true" /> Connect your AI
    </button>
  )
  const aiPanel = (
    <div className="ai-panel">
      {own ? (
        <p>
          <b>Your AI is connected.</b> Requests go from this browser straight to OpenRouter on your own key and never pass through our server.
        </p>
      ) : (
        <>
          <p>
            <b>Bring your own AI, optional.</b> Sign in with OpenRouter and the request goes from your browser straight to your account. Your key stays
            in this browser. Without it, OnionFork still works for free.
          </p>
          <div className="ai-actions">
            <button className="secondary" onClick={() => connectOpenRouter()}>
              Connect OpenRouter
            </button>
            <button className="link" onClick={() => setPasting(!pasting)}>
              {pasting ? 'Hide key box' : 'Or paste a key'}
            </button>
          </div>
          {pasting && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const v = String(new FormData(e.currentTarget).get('key') ?? '').trim()
                if (v) (setOwnKey(v), setOwn(v), setPasting(false))
              }}
            >
              <label htmlFor="orkey" className="sr">
                OpenRouter API key
              </label>
              <input id="orkey" name="key" type="password" autoComplete="off" placeholder="sk-or-..." />
              <button type="submit">Use this key</button>
            </form>
          )}
        </>
      )}
    </div>
  )
  const themeButton = (
    <button className="link quiet" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      {theme === 'dark' ? 'Light' : 'Dark'}<span className="long"> mode</span>
    </button>
  )

  useEffect(() => {
    try {
      if (brief) localStorage.setItem(KEY, JSON.stringify(brief))
      else localStorage.removeItem(KEY)
    } catch {
      /* storage can be off; the page still works */
    }
  }, [brief])

  /** Every edit goes through here so it can be undone. */
  const change = (next: Brief, recompute = true) => {
    if (brief) setPast((p) => [...p.slice(-39), brief])
    setBriefRaw(recompute ? rederive(next) : next)
  }
  const undo = () => {
    const last = past[past.length - 1]
    if (!last) return
    setPast((p) => p.slice(0, -1))
    setBriefRaw(last)
  }

  const [live, setLive] = useState<LiveState | null>(null)
  const [race, setRace] = useState(false)
  const timers = useRef<number[]>([])
  const skip = useRef<(() => void) | null>(null)
  const clearTimers = () => (timers.current.forEach((t) => clearTimeout(t)), (timers.current = []))

  const finish = (made: Brief, source: LiveState['source']) => {
    clearTimers()
    skip.current = null
    setLive(null)
    setPast([])
    setBriefRaw(made)
    setBusy(false)
    if (source === 'rules') setNote('The AI reader was not reachable, so this brief was made by the built-in rules. It is still quoted from the request.')
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const run = async (request: string) => {
    const req = request.trim()
    if (!req || busy) return
    setBusy(true)
    setNote('')
    const type = detectType(req)
    const decisions = decisionsFor(type)
    const label = (id: string) => decisions.find((d) => d.id === id)?.label ?? id
    const toEvent = (f: RawFinding, t: number): TraceEvent => {
      const quote = typeof f.quote === 'string' ? f.quote : ''
      const span = quote ? find(req, quote) : null
      const known = decisions.some((d) => d.id === f.id)
      const verdict = f.status === 'absent' ? 'absent' : !known || !span ? 'dropped' : f.status === 'stated' ? 'confirmed' : 'unclear'
      return { t: Math.round(t), id: String(f.id), label: label(String(f.id)), status: f.status, quote: span ? req.slice(span.start, span.end) : quote, verdict, span: span ?? undefined }
    }
    const t0 = performance.now()
    const events: TraceEvent[] = []
    let skipped = false
    skip.current = () => (skipped = true)
    setLive({ request: req, type, events: [], elapsed: 0, done: false, source: 'ai' })
    const tick = window.setInterval(() => setLive((l) => (l && !l.done ? { ...l, elapsed: performance.now() - t0 } : l)), 50)

    let findings: RawFinding[] | null = null
    let source: LiveState['source'] = 'ai'
    const key = ownKey()
    if (key) {
      // With your own OpenRouter account the request goes from this browser straight to OpenRouter.
      const mine = await askOwn(mask(req), type, key)
      if (mine) {
        findings = mine.findings as RawFinding[]
        source = 'own'
        const t = performance.now() - t0
        events.push(...findings.map((f) => toEvent(f, t)))
      } else setNote('Your OpenRouter account did not answer (it may have no credits), so the standard reader was used this time.')
    }
    if (!findings) {
      setLive((l) => l && { ...l, source: 'ai' })
      findings = await streamModel(mask(req), type, (f) => {
        events.push(toEvent(f, performance.now() - t0))
        setLive((l) => l && { ...l, events: [...events] })
      })
      source = 'ai'
    }
    if (!findings) {
      events.length = 0
      source = 'rules'
      const t = performance.now() - t0
      events.push(...rulesExtract(req, decisions.map((d) => d.id)).map((f) => toEvent(f, t)))
    }
    clearInterval(tick)
    const elapsed = performance.now() - t0
    setLive({ request: req, type, events: [...events], elapsed, done: true, source })
    const made = { ...makeBrief(req, source === 'rules' ? undefined : findings ?? undefined), trace: [...events], readMs: Math.round(elapsed) }
    if (skipped) return finish(made, source)
    skip.current = () => finish(made, source)
    timers.current.push(window.setTimeout(() => finish(made, source), 2200))
  }

  /** Play the recorded reading again, slowed down, with its real timings. */
  const replay = (b: Brief, slow = 4) => {
    if (!b.trace) return
    clearTimers()
    const base: LiveState = { request: b.request, type: b.type, events: [], elapsed: 0, done: false, source: 'replay', slow }
    setLive(base)
    const end = b.readMs ?? Math.max(0, ...b.trace.map((e) => e.t))
    const t0 = performance.now()
    const tick = window.setInterval(() => setLive((l) => (l && !l.done ? { ...l, elapsed: (performance.now() - t0) / slow } : l)), 50)
    b.trace.forEach((e, i) =>
      timers.current.push(window.setTimeout(() => setLive((l) => l && { ...l, events: b.trace!.slice(0, i + 1) }), e.t * slow)),
    )
    const close = () => (clearInterval(tick), clearTimers(), (skip.current = null), setLive(null))
    timers.current.push(
      window.setTimeout(() => {
        clearInterval(tick)
        setLive((l) => l && { ...l, events: b.trace!, elapsed: end, done: true })
        skip.current = close
        timers.current.push(window.setTimeout(close, 2600))
      }, end * slow + 50),
    )
    skip.current = close
  }

  const copy = async (what: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(what)
    setTimeout(() => setCopied(''), 1800)
  }

  const show = (id: string) => {
    setFlash(id)
    document.querySelector(`mark[data-item="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setTimeout(() => setFlash(null), 1600)
  }

  // Returning from OpenRouter's sign-in: swap the one-time code for a key kept in this browser.
  useEffect(() => {
    finishConnect().then((ok) => {
      if (ok === null) return
      setOwn(ownKey())
      setNote(ok ? '' : 'OpenRouter did not return a key. Nothing was changed.')
    })
  }, [])

  // A link such as /?sample=1 opens straight on a worked sample.
  const started = useRef(false)
  useEffect(() => {
    const n = new URLSearchParams(location.search).get('sample')
    const s = n ? SAMPLES[+n - 1] : undefined
    if (s && !started.current) {
      started.current = true
      setText(s.text)
      run(s.text)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (live) {
    return (
      <main className="work">
        <header className="brand">
          <span className="logo">OnionFork</span>
          <span className="tools">{themeButton}</span>
        </header>
        <Live live={live} onSkip={() => skip.current?.()} />
      </main>
    )
  }

  if (race && brief) {
    return (
      <main className="work">
        <header className="brand">
          <span className="logo">OnionFork</span>
          <span className="tools">{themeButton}</span>
        </header>
        <Race request={brief.request} type={brief.type} onBack={() => setRace(false)} />
      </main>
    )
  }

  if (!brief) {
    return (
      <main className="start">
        <header className="brand">
          <span className="logo">OnionFork</span>
          <span className="tools">
            {aiPill}
            {themeButton}
          </span>
        </header>
        <h1>
          A client sent you a vague request. <em>Find out what they actually said.</em>
        </h1>
        <p className="lede">
          Paste it below, exactly as it arrived. In a few seconds you get a brief you can edit and send: what they confirmed, what is unclear, what is
          missing, and the questions to ask before you quote. Free, no sign-in.
        </p>
        <ol className="steps">
          <li>Paste the request</li>
          <li>Check and edit the brief</li>
          <li>Copy it, or copy the questions</li>
        </ol>
        <label htmlFor="req" className="sr">
          Client request
        </label>
        <textarea
          id="req"
          value={text}
          maxLength={MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="Hi, I need a website for my shop. It should look modern and be ready soon..."
          rows={8}
          autoFocus
        />
        <div className="start-row">
          <button className="primary" disabled={!text.trim() || busy} onClick={() => run(text)}>
            {busy ? 'Reading the request…' : 'Make the brief'}
          </button>
          <span className="count" aria-live="polite">
            {text.length > MAX * 0.8 ? `${text.length} of ${MAX} characters` : ''}
          </span>
        </div>
        {aiPanel}
        <p className="samples">
          No request to hand? Try one:{' '}
          {SAMPLES.map((s) => (
            <button key={s.name} className="link" disabled={busy} title={s.note} onClick={() => (setText(s.text), run(s.text))}>
              {s.name}
            </button>
          ))}
        </p>
        {note && (
          <p className="note" role="status">
            {note}
          </p>
        )}
        <footer className="foot">
          A line is only marked Confirmed when it quotes the client's own words. Hours are planning estimates.{' '}
          <a href="https://github.com/oniondas/OnionFork">How it works</a>
        </footer>
      </main>
    )
  }

  const b = brief
  const setItem = (id: string, patch: Partial<Item>) =>
    change({ ...b, items: b.items.map((i) => (i.id === id ? { ...i, ...patch, edited: true } : i)) })
  const setHours = (id: string, side: 'floor' | 'ceiling', value: number) => {
    const base = (effort.hours as Record<string, { floor: number; ceiling: number }>)[id]
    const cur = { ...base, ...(b.hours?.[id] ?? {}) }
    const next = { ...cur, [side]: Math.max(0, Math.min(999, Math.round(value) || 0)) }
    if (next.ceiling < next.floor) next[side === 'floor' ? 'ceiling' : 'floor'] = next[side]
    change({ ...b, hours: { ...(b.hours ?? {}), [id]: next } })
  }
  const top3 = b.questions.filter((q) => q.hours > 0).slice(0, 3)
  const top3Hours = top3.reduce((s, q) => s + q.hours, 0)
  const sized = new Set(b.fork?.rows.map((r) => r.id))

  return (
    <main className="work" ref={top}>
      <header className="brand">
        <span className="logo">OnionFork</span>
        <span className="tools">
          {aiPill}
          {themeButton}
          {b.trace && b.trace.length > 0 && (
            <button className="link" onClick={() => replay(b)}>
              Replay<span className="long"> the reading</span>
            </button>
          )}
          <button className="link" onClick={undo} disabled={!past.length}>
            Undo
          </button>
          <button className="link" onClick={() => (setPast([]), setBriefRaw(null), setText(b.request))}>
            New request
          </button>
        </span>
      </header>

      {note && (
        <p className="note" role="status">
          {note}
        </p>
      )}

      <section className="headline" aria-label="Summary">
        {b.fork && b.fork.gap > 0 ? (
          <>
            <h1>
              This request could be a <b>{b.fork.floorHours}-hour</b> job or a <b>{b.fork.ceilingHours}-hour</b> job. It does not say which.
            </h1>
            {top3.length > 0 && (
              <p>
                {top3.length === 1 ? 'One answer' : `${top3.length} answers`} from the client would settle {top3Hours} of the {b.fork.gap} hours in
                between. They are the first questions below.
              </p>
            )}
          </>
        ) : b.fork ? (
          <h1>
            Every decision that changes the size of this job is settled: about <b>{b.fork.floorHours} hours</b>.
          </h1>
        ) : (
          <>
            <h1>
              {b.items.filter((i) => i.status === 'confirmed').length} confirmed, {b.items.filter((i) => i.status === 'unclear').length} unclear,{' '}
              {b.items.filter((i) => i.status === 'missing').length} missing.
            </h1>
            <p>
              OnionFork sizes website projects today. For other work it still separates what the client said from what they did not, and writes the
              questions.
            </p>
          </>
        )}
      </section>

      {b.fork && (
        <div className="range" role="img" aria-label={`Smallest reading ${b.fork.floorHours} hours, largest reading ${b.fork.ceilingHours} hours`}>
          <div className="range-track">
            <span
              className="range-fill"
              style={{ left: `${(b.fork.floorHours / Math.max(b.fork.ceilingHours, 1)) * 100}%`, right: 0 }}
            />
          </div>
          <div className="range-labels">
            <span>0 h</span>
            <span style={{ left: `${(b.fork.floorHours / Math.max(b.fork.ceilingHours, 1)) * 100}%` }}>smallest reading, {b.fork.floorHours} h</span>
            <span>largest reading, {b.fork.ceilingHours} h</span>
          </div>
        </div>
      )}
      <nav className="counts" aria-label="Sections">
        {STATUS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={`c-${s.id}`}>
            <b>{b.items.filter((i) => i.status === s.id).length}</b> {s.title.toLowerCase()}
          </a>
        ))}
        <a href="#questions">
          <b>{b.questions.length}</b> questions
        </a>
        <a href="#deliverables">
          <b>{b.deliverables.length}</b> deliverables
        </a>
        <button className="secondary race-btn" onClick={() => (setRace(true), window.scrollTo(0, 0))}>
          Race it against a plain AI brief
        </button>
      </nav>

      <div className="cols">
        <aside className="request" aria-label="Original request">
          <h2>The request, as sent</h2>
          <Marked brief={b} flash={flash} />
          <ul className="legend">
            <li>
              <mark className="m-c">solid line</mark> confirmed
            </li>
            <li>
              <mark className="m-u">wavy line</mark> unclear
            </li>
            <li>
              <mark className="m-v">shaded</mark> vague word ({b.vague.length})
            </li>
          </ul>
          {b.rejected.length > 0 && (
            <p className="small">
              {b.rejected.length} suggested {b.rejected.length === 1 ? 'line was' : 'lines were'} dropped because the quoted words are not in the
              request.
            </p>
          )}
          <p className="small">
            Read by {b.source === 'ai' ? 'an AI model, then checked by code' : 'built-in rules, no AI'}. Checklist: {b.typeLabel}.
          </p>
        </aside>

        <div className="brief">
          {STATUS.map((s) => {
            const rows = b.items.filter((i) => i.status === s.id)
            return (
              <section key={s.id} id={s.id} className={`group g-${s.id}`}>
                <h2>
                  {s.title} <span className="n">{rows.length}</span>
                </h2>
                <p className="hint">{s.hint}</p>
                {rows.length === 0 && <p className="empty">Nothing here.</p>}
                <ul>
                  {rows.map((i) => (
                    <li key={i.id} className="item">
                      <div className="item-head">
                        <span className="label">{i.label}</span>
                        <label className="move">
                          <span className="sr">Status of {i.label}</span>
                          <select
                            value={i.status}
                            onChange={(e) => setItem(i.id, { status: e.target.value as Status, size: i.size ?? 'middle' })}
                          >
                            <option value="confirmed">Confirmed</option>
                            <option value="unclear">Unclear</option>
                            <option value="missing">Missing</option>
                          </select>
                        </label>
                      </div>
                      {i.quote && i.status !== 'missing' ? (
                        <button className="quote" onClick={() => show(i.id)} title="Show this in the request">
                          “{i.quote}”
                        </button>
                      ) : i.status === 'confirmed' ? (
                        <span className="byyou">Confirmed by you, not quoted from the request</span>
                      ) : null}
                      <div className="item-edit">
                        <label>
                          <span className="sr">{i.status === 'confirmed' ? 'What was agreed' : 'Working assumption'} for {i.label}</span>
                          <input
                            value={i.value}
                            placeholder={i.status === 'confirmed' ? 'What was agreed' : 'To be confirmed. Type the answer when you have it.'}
                            onChange={(e) => setItem(i.id, { value: e.target.value })}
                          />
                        </label>
                        {i.status === 'confirmed' && sized.has(i.id) && (
                          <label>
                            <span className="sr">Size of {i.label}</span>
                            <select value={i.size ?? 'middle'} onChange={(e) => setItem(i.id, { size: e.target.value as Size })}>
                              <option value="floor">Small end</option>
                              <option value="middle">In between</option>
                              <option value="ceiling">Large end</option>
                            </select>
                          </label>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}

          <section className="questions" id="questions">
            <h2>Questions for the client</h2>
            <p className="hint">In order of how much of the project each answer settles.</p>
            <ol>
              {b.questions.map((q, n) => (
                <li key={q.id}>
                  <textarea
                    rows={2}
                    aria-label={`Question ${n + 1}`}
                    value={q.text}
                    onChange={(e) => change({ ...b, questions: b.questions.map((x, k) => (k === n ? { ...x, text: e.target.value, edited: true } : x)) }, false)}
                  />
                  <div className="q-meta">
                    <span>{q.hours > 0 ? `Settles ${q.hours} h. ` : ''}{q.why}</span>
                    <button
                      className="x"
                      aria-label={`Remove question ${n + 1}`}
                      onClick={() => change({ ...b, removed: [...(b.removed ?? []), `q:${q.id}`], questions: b.questions.filter((_, k) => k !== n) }, false)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button
              className="link"
              onClick={() =>
                change({ ...b, questions: [...b.questions, { id: `custom-${Date.now()}`, text: '', why: '', hours: 0, status: 'missing', custom: true }] }, false)
              }
            >
              Add a question
            </button>
          </section>
          <section className="deliver" id="deliverables">
            <h2>Deliverables checklist</h2>
            <p className="hint">Open points stay written as to be confirmed until the client answers.</p>
            <ul>
              {b.deliverables.map((d, n) => (
                <li key={d.id}>
                  <input
                    type="checkbox"
                    checked={d.done}
                    aria-label={`Done: ${d.text}`}
                    onChange={(e) => change({ ...b, deliverables: b.deliverables.map((x, k) => (k === n ? { ...x, done: e.target.checked } : x)) }, false)}
                  />
                  <textarea
                    rows={1}
                    className={d.tbc ? 'tbc' : ''}
                    aria-label={`Deliverable ${n + 1}`}
                    value={d.text}
                    onChange={(e) =>
                      change({ ...b, deliverables: b.deliverables.map((x, k) => (k === n ? { ...x, text: e.target.value, edited: true } : x)) }, false)
                    }
                  />
                  <button
                    className="x"
                    aria-label={`Remove deliverable ${n + 1}`}
                    onClick={() => change({ ...b, removed: [...(b.removed ?? []), `d:${d.id}`], deliverables: b.deliverables.filter((_, k) => k !== n) }, false)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <button
              className="link"
              onClick={() => change({ ...b, deliverables: [...b.deliverables, { id: `custom-${Date.now()}`, text: '', done: false, tbc: false, custom: true }] }, false)}
            >
              Add a deliverable
            </button>
          </section>

          {b.fork && (
            <section className="fork">
              <h2>Two honest readings</h2>
              <p className="hint">
                Smallest and largest version of each open decision. Hours are planning estimates for one freelancer. Change any number to match how you
                work.
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Decision</th>
                      <th scope="col">Smallest reading</th>
                      <th scope="col">Largest reading</th>
                      <th scope="col" className="num">
                        Gap
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.fork.rows.map((r) => (
                      <tr key={r.id} className={r.settled ? 'settled' : ''}>
                        <th scope="row">
                          {r.label}
                          {r.argument && <span className="argue">If nobody asks: {r.argument}</span>}
                        </th>
                        {r.settled ? (
                          <td colSpan={2}>
                            Settled: {r.floor.text || 'agreed'} <span className="h">{r.floor.hours} h</span>
                          </td>
                        ) : (
                          <>
                            <td>
                              {r.floor.text}
                              <label className="hours">
                                <span className="sr">Hours for the smallest reading of {r.label}</span>
                                <input type="number" min={0} max={999} value={r.floor.hours} onChange={(e) => setHours(r.id, 'floor', +e.target.value)} /> h
                              </label>
                            </td>
                            <td>
                              {r.ceiling.text}
                              <label className="hours">
                                <span className="sr">Hours for the largest reading of {r.label}</span>
                                <input type="number" min={0} max={999} value={r.ceiling.hours} onChange={(e) => setHours(r.id, 'ceiling', +e.target.value)} /> h
                              </label>
                            </td>
                          </>
                        )}
                        <td className="num">{r.gap ? `${r.gap} h` : 'none'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Whole project</th>
                      <td>{b.fork.floorHours} h</td>
                      <td>{b.fork.ceilingHours} h</td>
                      <td className="num">{b.fork.gap} h</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

        </div>
      </div>

      <div className="copybar" role="group" aria-label="Copy">
        <button className="primary" onClick={() => copy('brief', briefText(b))}>
          {copied === 'brief' ? 'Copied' : 'Copy brief'}
        </button>
        <button onClick={() => copy('questions', questionsMessage(b))}>{copied === 'questions' ? 'Copied' : <>Copy questions<span className="long"> as a message</span></>}</button>
        <button onClick={() => copy('md', briefText(b, true))}>{copied === 'md' ? 'Copied' : <><span className="long">Copy as </span>Markdown</>}</button>
        <span className="sr" aria-live="polite">
          {copied ? 'Copied to the clipboard' : ''}
        </span>
      </div>
    </main>
  )
}
