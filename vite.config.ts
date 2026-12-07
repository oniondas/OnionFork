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
        const { handle, handleStream } = await server.ssrLoadModule('/server/extract.ts')
        let input: any = null
        try {
          input = JSON.parse(raw)
        } catch {
          /* handled as a bad request */
        }
        if (input?.stream) {
          let started = false
          await handleStream(
            input,
            'local',
            process.env.ANTHROPIC_API_KEY ?? process.env.Claude_api_key,
            (status: number) => {
              if (started) return
              started = true
              res.statusCode = status
              res.setHeader('content-type', 'text/plain; charset=utf-8')
            },
            (text: string) => res.write(text),
          )
          res.end()
          return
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
