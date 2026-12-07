import { handle } from '../server/extract.ts'
import { makeBrief } from '../src/engine/brief.ts'
const SHOP='I need a new website designed (Modern) for a computer + mobile repair shop. Logo is already designed. Once website is ready, will need SEO. Only experts apply please.'
for (let i=0;i<3;i++){
  const out = await handle({request:SHOP,type:'website'},'t',process.env.Claude_api_key)
  if(out.status!==200){console.log(out);continue}
  const b = makeBrief(SHOP, out.body.findings as any)
  console.log(out.body.ms,'ms attempts',out.body.attempts, b.items.map(i=>`${i.id}:${i.status[0]}${i.quote?`"${i.quote}"`:''}`).join(' | '), 'rej',b.rejected.length, b.fork?.floorHours,b.fork?.ceilingHours)
}
