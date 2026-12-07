import { handle, handleStream } from '../server/extract.js'

export const config = { maxDuration: 30 }

// Vercel function: POST /api/brief with { request, type }. Add { stream: true } for the live view.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' })
    return
  }
  const who = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim()
  const key = process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key
  res.setHeader('cache-control', 'no-store')
  if (req.body?.stream) {
    let started = false
    await handleStream(
      req.body,
      who,
      key,
      (status) => {
        if (started) return
        started = true
        res.statusCode = status
        res.setHeader('content-type', 'text/plain; charset=utf-8')
        res.setHeader('x-accel-buffering', 'no')
      },
      (text) => res.write(text),
    )
    res.end()
    return
  }
  const out = await handle(req.body, who, key)
  res.status(out.status).json(out.body)
}
