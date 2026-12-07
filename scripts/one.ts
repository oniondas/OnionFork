// Debug helper: show the raw model reply for one request id from tests/requests.json.
import { readFileSync } from 'node:fs'
import { handle } from '../server/extract.ts'
import { detectType } from '../src/engine/brief.ts'
const set = JSON.parse(readFileSync(new URL('../tests/requests.json', import.meta.url), 'utf8')).requests
const r = set.find((x: { id: string }) => x.id === process.argv[2])
console.log(r.text.length, JSON.stringify(await handle({ request: r.text, type: detectType(r.text) }, 'one', process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key)).slice(0, 600))
