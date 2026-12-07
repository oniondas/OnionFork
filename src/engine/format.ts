import type { Brief, Item } from './types'

const TITLE = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' } as const

function line(i: Item): string {
  if (i.status === 'confirmed') {
    const said = i.quote ? ` (client said: "${i.quote}")` : ' (confirmed outside the request)'
    return `${i.label}: ${i.value || 'as stated'}${said}`
  }
  if (i.status === 'unclear') return `${i.label}: to be confirmed${i.value ? `, working assumption: ${i.value}` : ''} (client said: "${i.quote ?? ''}")`
  return `${i.label}: to be confirmed${i.value ? `, working assumption: ${i.value}` : ''} (not in the request)`
}

/** The brief as plain text or Markdown, ready to paste into an email, a chat or a document. */
export function briefText(b: Brief, md = false): string {
  const h = (t: string) => (md ? `## ${t}` : t.toUpperCase())
  const li = (t: string) => `- ${t}`
  const out: string[] = [md ? `# Project brief: ${b.typeLabel}` : `PROJECT BRIEF: ${b.typeLabel}`, '']
  out.push(h('Original request'), md ? `> ${b.request.trim().replace(/\n/g, '\n> ')}` : `"${b.request.trim()}"`, '')
  for (const s of ['confirmed', 'unclear', 'missing'] as const) {
    const rows = b.items.filter((i) => i.status === s)
    out.push(h(`${TITLE[s]} (${rows.length})`))
    out.push(...(rows.length ? rows.map((i) => li(line(i))) : [li('None')]), '')
  }
  if (b.fork) {
    out.push(h('Size of the project'))
    out.push(`Smallest honest reading: about ${b.fork.floorHours} hours. Largest honest reading: about ${b.fork.ceilingHours} hours. Hours are planning estimates.`, '')
  }
  if (b.deliverables.length) {
    out.push(h('Deliverables'))
    out.push(...b.deliverables.map((d) => (md ? `- [${d.done ? 'x' : ' '}] ${d.text}` : `[${d.done ? 'x' : ' '}] ${d.text}`)), '')
  }
  if (b.questions.length) {
    out.push(h('Questions for the client'))
    out.push(...b.questions.map((q, n) => `${n + 1}. ${q.text}`), '')
  }
  return out.join('\n').trim() + '\n'
}

/** Only the questions, written as a message the freelancer can send as it is. */
export function questionsMessage(b: Brief): string {
  if (!b.questions.length) return 'Thanks, I have everything I need to start.'
  const n = b.questions.length
  return [
    'Thanks for the details. Before I quote, I need to check a few things so we both mean the same project.',
    '',
    ...b.questions.map((q, i) => `${i + 1}. ${q.text}`),
    '',
    n > 3 ? 'The first three matter most for the price. Short answers are fine.' : 'Short answers are fine.',
  ].join('\n')
}
