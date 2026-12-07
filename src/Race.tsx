import { useEffect, useMemo, useState } from 'react'
import type { RawFinding } from './engine/types'
import { makeBrief, decisionsFor } from './engine/brief'
import { briefText } from './engine/format'
import { flagClaims, measure } from './engine/claims'
import { find, mask } from './engine/text'
import { streamModel, streamText } from './stream'

interface Side {
  start: number
  end: number | null
  failed: boolean
  busy?: boolean
}

const clean = (t: string) => t.replace(/\*\*/g, '').replace(/^#{1,6}\s*/gm, '').replace(/^---+$/gm, '')

/**
 * Same request, same model, started at the same moment: one side is asked
 * plainly for a project brief, the other is OnionFork. Both stream for real.
 * Lines in the plain brief that state a feature or a number the client never
 * gave are marked as they appear.
 */
export function Race({ request, type, onBack }: { request: string; type: string; onBack: () => void }) {
  const [plain, setPlain] = useState('')
  const [found, setFound] = useState<RawFinding[]>([])
  const [a, setA] = useState<Side>({ start: 0, end: null, failed: false })
  const [b, setB] = useState<Side>({ start: 0, end: null, failed: false })
  const [now, setNow] = useState(0)

  useEffect(() => {
    // Each run of this effect owns its results; a superseded run is ignored, never cut off mid-stream.
    let live = true
    const t0 = performance.now()
    setPlain('')
    setFound([])
    setA({ start: t0, end: null, failed: false })
    setB({ start: t0, end: null, failed: false })
    const tick = setInterval(() => live && setNow(performance.now()), 50)
    const left = streamText({ request: mask(request), type, baseline: true }, (t) => live && setPlain(t)).then((ok) => live && setA((s) => ({ ...s, end: performance.now(), failed: ok !== true, busy: ok === 'busy' })))
    const got: RawFinding[] = []
    const right = streamModel(mask(request), type, (f) => live && (got.push(f), setFound([...got]))).then((r) => live && setB((s) => ({ ...s, end: performance.now(), failed: r === null })))
    Promise.all([left, right]).then(() => (clearInterval(tick), live && setNow(performance.now())))
    return () => {
      live = false
      clearInterval(tick)
    }
  }, [request, type])

  const flags = useMemo(() => flagClaims(plain, request), [plain, request])
  const parts = useMemo(() => {
    const out: { text: string; why?: string }[] = []
    let at = 0
    for (const f of flags) {
      if (f.start > at) out.push({ text: clean(plain.slice(at, f.start)) })
      out.push({ text: plain.slice(f.start, f.end), why: f.why })
      at = f.end
    }
    out.push({ text: clean(plain.slice(at)) })
    return out
  }, [plain, flags])

  const decisions = decisionsFor(type)
  const rows = found
    .filter((f) => f.status !== 'absent')
    .map((f) => {
      const ok = !!(f.quote && find(request, f.quote)) && decisions.some((d) => d.id === f.id)
      return { id: f.id, label: decisions.find((d) => d.id === f.id)?.label ?? f.id, quote: f.quote ?? '', verdict: !ok ? 'dropped' : f.status === 'stated' ? 'confirmed' : 'unclear' }
    })
  const done = a.end !== null && b.end !== null
  const ours = useMemo(() => (b.end && !b.failed ? measure(briefText(makeBrief(request, found)), request) : null), [b.end, b.failed, found, request])
  const theirs = useMemo(() => (a.end && !a.failed ? measure(plain, request) : null), [a.end, a.failed, plain, request])
  const secs = (s: Side) => (((s.end ?? now) - s.start) / 1000).toFixed(1)
  const features = new Set(flags.filter((f) => f.why.startsWith('Feature')).map((f) => f.why)).size
  const numbers = new Set(flags.filter((f) => !f.why.startsWith('Feature')).map((f) => plain.slice(f.start, f.end).toLowerCase())).size

  if (a.failed && (b.failed || a.busy))
    return (
      <section className="race">
        <p>
          {a.busy
            ? 'Too many AI calls from this connection in the last minute. Wait a minute and race again; the brief itself is unaffected.'
            : 'The race needs the AI reader, and it is not reachable right now. The brief itself still works on the built-in rules.'}
        </p>
        <button className="link" onClick={onBack}>
          Back to the brief
        </button>
      </section>
    )

  return (
    <section className="race">
      <div className="race-head">
        <h1>Same request. Same AI model. Started together.</h1>
        <p>
          Left: the model asked plainly to write a project brief. Right: OnionFork. Both are streaming for real. Marked words on the left are features or
          numbers the client never gave.
        </p>
      </div>
      <div className="race-cols">
        <div className="lane">
          <div className="lane-head">
            <h2>Plain AI brief</h2>
            <span className="clock">{secs(a)} s</span>
          </div>
          <p className="lane-stats">
            <b>{features}</b> features never mentioned · <b>{numbers}</b> numbers never given · {plain.split(/\s+/).filter(Boolean).length} words
          </p>
          <div className="plain">
            {parts.map((p, i) =>
              p.why ? (
                <mark key={i} className="claim" title={p.why}>
                  {p.text}
                </mark>
              ) : (
                <span key={i}>{p.text}</span>
              ),
            )}
            {a.end === null && <span className="caret" aria-hidden="true" />}
          </div>
        </div>
        <div className="lane">
          <div className="lane-head">
            <h2>OnionFork</h2>
            <span className="clock">{secs(b)} s</span>
          </div>
          <p className="lane-stats">
            <b>{rows.filter((r) => r.verdict !== 'dropped').length}</b> lines, each quoting the client · <b>{rows.filter((r) => r.verdict === 'dropped').length}</b>{' '}
            dropped by the check
          </p>
          <ol className="live-log">
            {rows.map((r) => (
              <li key={r.id} className={`row v-${r.verdict}`}>
                <span className="t">{r.verdict === 'confirmed' ? '✓' : r.verdict === 'unclear' ? '~' : '✕'}</span>
                <span className="what">
                  <b>{r.label}</b>
                  {r.quote && <q>{r.quote}</q>}
                </span>
              </li>
            ))}
            {b.end === null && <li className="row waiting">reading…</li>}
            {b.end !== null && !b.failed && (
              <li className="row sum">Everything else stays open and becomes a question for the client. Nothing is filled in.</li>
            )}
          </ol>
        </div>
      </div>
      {done && theirs && ours && (
        <div className="score">
          <h2>Result</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col" />
                  <th scope="col">Plain AI brief</th>
                  <th scope="col">OnionFork</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Time to finish</th>
                  <td>{secs(a)} s</td>
                  <td>{secs(b)} s</td>
                </tr>
                <tr>
                  <th scope="row">Features the client never mentioned, written in</th>
                  <td>{theirs.addedFeatures}</td>
                  <td>{ours.addedFeatures}</td>
                </tr>
                <tr>
                  <th scope="row">Numbers the client never gave, written in</th>
                  <td>{theirs.inventedNumbers}</td>
                  <td>{ours.inventedNumbers}</td>
                </tr>
                <tr>
                  <th scope="row">Separates confirmed, unclear and missing</th>
                  <td>{theirs.separatesStatus ? 'yes' : 'no'}</td>
                  <td>{ours.separatesStatus ? 'yes' : 'no'}</td>
                </tr>
                <tr>
                  <th scope="row">Typical cost per brief (from our 30-request benchmark)</th>
                  <td>Rs 0.09</td>
                  <td>Rs 0.017</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="small">Counted by the same rules as the benchmark in the repository. A plain brief's additions can be good ideas; the point is that they are written as if the client asked for them.</p>
        </div>
      )}
      <button className="secondary race-back" onClick={onBack}>
        Back to the brief
      </button>
    </section>
  )
}
