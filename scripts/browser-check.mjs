// Browser checks at phone and laptop size: no sideways scroll, edit survives reload, copy works, AI-off fallback.
// Needs playwright-core and Chrome; start `npm run dev -- --port 5199` first.
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const out = {}
for (const [name, w, h] of [['phone', 360, 760], ['laptop', 1366, 768]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: name === 'phone', hasTouch: name === 'phone' })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await p.goto('http://localhost:5199/')
  out[name + '_start_overflow'] = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await p.screenshot({ path: `/tmp/shots/${name}-start.png` })
  const t0 = Date.now()
  await p.getByRole('button', { name: 'Bakery, in a hurry' }).click()
  await p.getByRole('heading', { name: 'Confirmed' }).waitFor()
  out[name + '_ms'] = Date.now() - t0
  await p.waitForTimeout(800)
  out[name + '_overflow'] = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  out[name + '_h1'] = await p.locator('.headline h1').innerText()
  await p.screenshot({ path: `/tmp/shots/${name}-fold.png` })
  await p.screenshot({ path: `/tmp/shots/${name}-full.png`, fullPage: true })
  // edit, reload, check it stays
  const before = await p.locator('.headline h1').innerText()
  await p.getByLabel('Status of Number of pages').selectOption('confirmed')
  await p.getByLabel('What was agreed for Number of pages').fill('Four pages')
  const after = await p.locator('.headline h1').innerText()
  await p.reload()
  out[name + '_edit'] = { changed: before !== after, kept: (await p.getByLabel('What was agreed for Number of pages').inputValue()) === 'Four pages' }
  await p.getByRole('button', { name: 'Copy brief' }).click()
  const clip = await p.evaluate(() => navigator.clipboard.readText())
  out[name + '_copy'] = clip.includes('Four pages') && clip.includes('QUESTIONS FOR THE CLIENT')
  if (name === 'laptop') { out.clip = clip; await p.getByRole('button', { name: 'Copy questions as a message' }).click(); out.msg = await p.evaluate(() => navigator.clipboard.readText()) }
  await p.getByRole('button', { name: 'Undo' }).click().catch(() => {})
  // small tap targets
  out[name + '_small'] = await p.evaluate(() => [...document.querySelectorAll('button,select,input,textarea,a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 24 }).map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).slice(0, 20) + ':' + Math.round(e.getBoundingClientRect().height)).slice(0, 12))
  out[name + '_errors'] = errs
  await ctx.close()
}
// AI off: block the API
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } })
const p = await ctx.newPage()
await p.route('**/api/brief', (r) => r.abort())
await p.goto('http://localhost:5199/?sample=1')
await p.getByRole('heading', { name: 'Confirmed' }).waitFor()
out.offline = { note: await p.locator('.note').innerText(), h1: await p.locator('.headline h1').innerText() }
await b.close()
console.log(JSON.stringify(out, null, 1))
