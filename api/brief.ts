import { handle } from '../server/extract.js'

export const config = { maxDuration: 30 }

// Vercel function: POST /api/brief with { request, type }.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' })
    return
  }
  const who = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim()
  const key = process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key
  const out = await handle(req.body, who, key)
  res.setHeader('cache-control', 'no-store')
  res.status(out.status).json(out.body)
}
