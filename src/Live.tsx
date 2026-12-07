import { useMemo } from 'react'
import type { TraceEvent } from './engine/types'
import { buildFork } from './engine/fork'
import { decisionsFor } from './engine/brief'
import type { Item } from './engine/types'

export interface LiveState {
  request: string
  type: string
  events: TraceEvent[]
  elapsed: number
  done: boolean
  source: 'ai' | 'own' | 'rules' | 'replay'
  slow?: number
}

const VERDICT: Record<TraceEvent['verdict'], string> = {
  confirmed: 'found in the request: Confirmed',
  unclear: 'found in the request: Unclear',
  dropped: 'not in the request: dropped',
  absent: 'not mentioned',
}

/**
 * The reading, shown as it happens. Every row is a real finding from the
 * model's reply, appearing when it arrived, with the verdict of the quote
 * check made in this browser. Nothing here is a canned animation.
 */
export function Live({ live, onSkip }: { live: LiveState; onSkip: () => void }) {
  const decisions = decisionsFor(live.type)
  const shown = live.events.filter((e) => e.verdict !== 'absent')
  const items: Item[] = useMemo(() => {
    const got = new Map(live.events.map((e) => [e.id, e]))
    return decisions.map((d) => {
      const e = got.get(d.id)
      const status = e && (e.verdict === 'confirmed' || e.verdict === 'unclear') ? e.verdict : 'missing'
      return { id: d.id, label: d.label, status, value: '' } as Item
    })
  }, [live.events, decisions])
  const fork = buildFork(items)

  const marks = useMemo(() => {
    const t = live.request
    const tag: (string | undefined)[] = Array.from({ length: t.length })
    for (const e of live.events) if (e.span && (e.verdict === 'confirmed' || e.verdict === 'unclear')) for (let k = e.span.start; k < e.span.end; k++) tag[k] = e.verdict
    const out: { text: string; v?: string }[] = []
    for (let k = 0; k < t.length; k++) {
      const last = out[out.length - 1]
      if (last && last.v === tag[k]) last.text += t[k]
      else out.push({ text: t[k], v: tag[k] })
    }
    return out
  }, [live.events, live.request])

  const found = shown.filter((e) => e.verdict !== 'dropped').length
  const dropped = shown.filter((e) => e.verdict === 'dropped').length
  const open = decisions.length - found
  const secs = (live.elapsed / 1000).toFixed(2)
  const who =
    live.source === 'rules'
      ? 'Built-in rules (the AI reader was not reachable)'
      : live.source === 'own'
        ? 'Your own AI account'
        : live.source === 'replay'
          ? `Replay of the real reading${live.slow && live.slow > 1 ? `, ${live.slow}× slower` : ''}`
          : 'AI reader, checked by code in your browser'

  return (
    <section className="live" aria-live="polite" aria-busy={!live.done}>
      <div className="live-head">
        <p className="live-who">{who}</p>
        <p className="live-clock">
          {live.done ? 'Read in' : 'Reading'} <b>{secs} s</b>
        </p>
      </div>
      <div className="live-cols">
        <div>
          <p className="request-text live-text">
            {marks.map((m, i) =>
              m.v ? (
                <mark key={i} className={`${m.v === 'confirmed' ? 'm-c' : 'm-u'} pop`}>
                  {m.text}
                </mark>
              ) : (
                <span key={i}>{m.text}</span>
              ),
            )}
          </p>
          {fork && (
            <div className="range live-range">
              <div className="range-track">
                <span className="range-fill" style={{ left: `${(fork.floorHours / Math.max(fork.ceilingHours, 1)) * 100}%`, right: 0 }} />
              </div>
              <div className="range-labels">
                <span />
                <span style={{ left: `${(fork.floorHours / Math.max(fork.ceilingHours, 1)) * 100}%` }}>{fork.floorHours} h</span>
                <span>{fork.ceilingHours} h</span>
              </div>
            </div>
          )}
        </div>
        <ol className="live-log">
          {shown.map((e) => (
            <li key={e.id} className={`row v-${e.verdict}`}>
              <span className="t">+{(e.t / 1000).toFixed(2)} s</span>
              <span className="what">
                <b>{e.label}</b>
                {e.quote && <q>{e.quote}</q>}
                <span className="verdict">{VERDICT[e.verdict]}</span>
              </span>
            </li>
          ))}
          {!live.done && <li className="row waiting">waiting for the next finding…</li>}
          {live.done && (
            <li className="row sum">
              {decisions.length} decisions checked. {found} found in the request{dropped ? `, ${dropped} dropped because the words are not in it` : ''}, {open}{' '}
              still open.
            </li>
          )}
        </ol>
      </div>
      <button className="link quiet live-skip" onClick={onSkip}>
        {live.done ? 'Show the brief' : 'Skip'}
      </button>
    </section>
  )
}
