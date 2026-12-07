// Checks the browser-side OpenRouter call shape from Node. Usage: OPENROUTER_API_KEY=... npx tsx scripts/try-openrouter.ts [model]
import { askOwn } from '../src/byok.ts'
import { makeBrief } from '../src/engine/brief.ts'
const SHOP = 'I need a new website designed (Modern) for a computer + mobile repair shop. Logo is already designed. Once website is ready, will need SEO. Only experts apply please.'
const out = await askOwn(SHOP, 'website', process.env.OPENROUTER_API_KEY ?? process.env.Openrouter_api_key ?? '', process.argv[2])
if (!out) console.log('no usable answer')
else { const b = makeBrief(SHOP, out.findings as never); console.log(b.items.map((i) => `${i.id}:${i.status}`).join(' '), 'dropped', b.rejected.length) }
