import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// In local development, answer /api/brief with the same handler the hosted function uses.
function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use('/api/brief', async (req, res) => {
        let raw = ''
        for await (const chunk of req) raw += chunk
        const { handle } = await server.ssrLoadModule('/server/extract.ts')
        let input: unknown = null
        try {
          input = JSON.parse(raw)
        } catch {
          /* handled as a bad request */
        }
        const out = await handle(input, 'local', process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key)
        res.statusCode = out.status
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(out.body))
      })
    },
  }
}

export default defineConfig({ plugins: [react(), localApi()] })
