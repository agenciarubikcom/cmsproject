// Sitio público compilado, como en producción (ADR 0026): `npm run build` y después `npm run start:site`.
// Hace lo mismo que `react-router-serve` (archivos con caché larga, compresión y SSR) y además reenvía a
// la API solo lo público (GET/HEAD de /api/public/*: imágenes de la biblioteca), igual que el proxy de
// desarrollo. El resto de la API (panel, sesiones) no se expone desde el sitio.
// Escucha en 127.0.0.1:5175 (SITE_HOST y PORT para cambiarlo); la API, en API_URL. Caché de las páginas
// para Cloudflare: SITE_EDGE_SECONDS (ADR 0029).
import { existsSync } from 'node:fs'
import { request } from 'node:http'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ServerBuild } from 'react-router'
import { edgeSeconds, pageCacheControl } from './cache/pages'

// Antes de cargar React: los `import` se evalúan primero, y React elige su versión según NODE_ENV.
process.env.NODE_ENV = process.env.NODE_ENV ?? 'production'
// La misma configuración local que la API (API_URL, SITE_EDGE_SECONDS); lo del entorno tiene prioridad.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const { createRequestHandler } = await import('@react-router/express')
const { default: compression } = await import('compression')
const { default: express } = await import('express')

const dist = resolve('dist-site')
const serverBuild = join(dist, 'server', 'index.js')
if (!existsSync(serverBuild)) {
  console.error('No está compilado el sitio: corré npm run build.')
  process.exit(1)
}
const api = new URL(process.env.API_URL ?? 'http://127.0.0.1:3001')
const host = process.env.SITE_HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 5175)
const build = (await import(pathToFileURL(serverBuild).href)) as ServerBuild

const app = express()
app.disable('x-powered-by')
app.use(compression())
// Los archivos con huella en el nombre no cambian: caché de un año.
app.use('/assets', express.static(join(dist, 'client', 'assets'), { immutable: true, maxAge: '1y' }))
app.use(express.static(join(dist, 'client'), { maxAge: '1h' }))

app.use('/api', (req, res) => {
  if (!req.originalUrl.startsWith('/api/public/') || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.status(404).json({ error: 'No encontrado.' })
    return
  }
  // Sin cookies ni encabezados del navegador: la API pública no los necesita.
  const upstream = request(
    { hostname: api.hostname, port: api.port, path: req.originalUrl, method: req.method, headers: { accept: req.headers.accept ?? '*/*' } },
    (r) => {
      res.status(r.statusCode ?? 502)
      for (const [k, v] of Object.entries(r.headers)) if (v !== undefined && k !== 'connection' && k !== 'transfer-encoding') res.setHeader(k, v)
      r.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'La API no responde.' })
    else res.end()
  })
  upstream.end()
})

// Páginas (y sus datos al navegar, `.data`): caché compartida para Cloudflare, según el resultado (ADR 0029).
// Lo que ya trae su propia caché (robots.txt, sitemap.xml) la conserva.
const edge = edgeSeconds(process.env)
app.use((req, res, next) => {
  // La vista previa de notas sin publicar (ADR 0031) no se guarda nunca, tampoco su 404.
  const never = req.path.startsWith('/vista-previa/')
  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => typeof res
  res.writeHead = ((status: number, ...rest: unknown[]) => {
    if (never) res.setHeader('Cache-Control', 'no-store')
    else if (!res.getHeader('Cache-Control')) res.setHeader('Cache-Control', pageCacheControl(status, edge))
    return writeHead(status, ...rest)
  }) as typeof res.writeHead
  next()
})

app.all('*', createRequestHandler({ build, mode: process.env.NODE_ENV }))

const server = app.listen(port, host, () => console.log(`Sitio (compilado) en http://${host === '127.0.0.1' ? 'localhost' : host}:${port} · API: ${api.origin}`))
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => server.close())
