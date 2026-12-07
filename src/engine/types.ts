export type Status = 'confirmed' | 'unclear' | 'missing'
export type Size = 'floor' | 'middle' | 'ceiling'

/** One finding as it arrives from an extractor (AI or rules), before any checking. */
export interface RawFinding {
  id: string
  status: 'stated' | 'vague' | 'absent'
  quote?: string
  value?: string
  size?: Size
}

export interface Span {
  start: number
  end: number
}

/** One line of the brief. A confirmed or unclear item always carries a quote found in the request. */
export interface Item {
  id: string
  label: string
  status: Status
  quote?: string
  span?: Span
  value: string
  size?: Size
  /** true when the person edited this line by hand */
  edited?: boolean
}

export interface VagueHit {
  term: string
  group: string
  why: string
  span: Span
}

export interface Rejection {
  id: string
  quote: string
  reason: string
}

export interface ForkRow {
  id: string
  label: string
  floor: { text: string; hours: number }
  ceiling: { text: string; hours: number }
  gap: number
  settled: boolean
  argument?: string
}

export interface Fork {
  rows: ForkRow[]
  floorHours: number
  ceilingHours: number
  gap: number
}

export interface Question {
  id: string
  text: string
  why: string
  hours: number
  status: Status
  edited?: boolean
  custom?: boolean
}

export interface Brief {
  request: string
  type: string
  typeLabel: string
  source: 'ai' | 'rules'
  items: Item[]
  vague: VagueHit[]
  rejected: Rejection[]
  fork: Fork | null
  questions: Question[]
  deliverables: Deliverable[]
  /** hours the person changed, by decision id */
  hours?: Record<string, { floor: number; ceiling: number }>
  /** what happened while the request was read, for the live view and its replay */
  trace?: TraceEvent[]
  readMs?: number
  /** ids of questions and deliverables the person removed */
  removed?: string[]
}

export interface Deliverable {
  id: string
  text: string
  done: boolean
  tbc: boolean
  edited?: boolean
  custom?: boolean
}

/** One finding as it arrived during reading, and what the code check made of it. */
export interface TraceEvent {
  t: number
  id: string
  label: string
  status: 'stated' | 'vague' | 'absent'
  quote: string
  verdict: 'confirmed' | 'unclear' | 'dropped' | 'absent'
  span?: Span
}
