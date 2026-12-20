import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Runs the Vercel functions in /api inside the dev server, so `npm run dev`
 * behaves like production (telemetry → telemetry_events.jsonl, /api/stats, /api/chat).
 */
function localApi() {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next()
        const name = req.url.slice(5).split('?')[0].replace(/[^a-z-]/g, '')
        const file = path.resolve(__dirname, 'api', `${name}.js`)
        if (!name || !fs.existsSync(file)) return next()
        try {
          const mod = await server.ssrLoadModule(file)
          await mod.default(req, res)
        } catch (err) {
          console.error(`[api/${name}]`, err)
          res.statusCode = 500
          res.end(JSON.stringify({ error: err.message }))
        }
      })
    },
  }
}

/** Absolute URLs for social previews (LinkedIn/WhatsApp need them). */
function siteUrl() {
  return {
    name: 'site-url',
    transformIndexHtml(html) {
      const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL
      const url = (process.env.VITE_SITE_URL || (prod ? `https://${prod}` : '')).replace(/\/$/, '')
      return html.replaceAll('%SITE_URL%', url)
    },
  }
}

export default defineConfig(({ mode }) => {
  // Make server-only keys from .env.local (GEMINI_API_KEY, STATS_KEY…) visible to /api in dev.
  for (const [k, v] of Object.entries(loadEnv(mode, __dirname, ''))) {
    if (process.env[k] === undefined) process.env[k] = v
  }
  return {
    plugins: [react(), localApi(), siteUrl()],
    server: {
      port: 5173,
      host: true,
    },
  }
})
