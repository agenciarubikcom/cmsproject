// Sitio público compilado, como en producción (ADR 0026): `npm run build` y después `npm run start:site`.
// Hace lo mismo que `react-router-serve` (archivos con caché larga, compresión y SSR) y además reenvía a
// la API solo lo público (GET/HEAD de /api/public/*: imágenes de la biblioteca), igual que el proxy de
// desarrollo. El panel vive en /cms-edit (ADR 0033): lo sirve compilado y le reenvía sus pedidos a la API.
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

// --- Panel (ADR 0033): /cms-edit, en el mismo dominio del sitio ---
// Lo compilado del panel (`dist/`): sus archivos con huella, con caché larga; la página, nunca en caché
// (ni en Cloudflare). Sus pedidos a la API (/cms-edit/api/...) pasan tal cual, con la cookie de sesión y
// el origen (la API controla los dos), sin el prefijo.
const PANEL = '/cms-edit'
/**
 * Dirección del lector para la API: la que pone Cloudflare (CF-Connecting-IP) si está delante, o la de la
 * conexión. Siempre reemplaza a la X-Forwarded-For que mande el navegador: si no, se podría falsificar
 * (por ejemplo, para saltarse el límite de intentos de inicio de sesión).
 */
const clientIp = (req: { headers: Record<string, string | string[] | undefined>; socket: { remoteAddress?: string } }) => {
  const cf = req.headers['cf-connecting-ip']
  return (typeof cf === 'string' && cf) || req.socket.remoteAddress || ''
}
const panelDir = resolve('dist')
const hopByHop = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer'])
app.use(`${PANEL}/api`, (req, res) => {
  const headers = { ...Object.fromEntries(Object.entries(req.headers).filter(([k]) => !hopByHop.has(k) && k !== 'host' && k !== 'x-forwarded-for')), 'x-forwarded-for': clientIp(req) }
  const upstream = request({ hostname: api.hostname, port: api.port, path: req.originalUrl.slice(PANEL.length), method: req.method, headers }, (r) => {
    res.status(r.statusCode ?? 502)
    for (const [k, v] of Object.entries(r.headers)) if (v !== undefined && !hopByHop.has(k)) res.setHeader(k, v)
    if (!r.headers['cache-control']) res.setHeader('Cache-Control', 'no-store')
    r.pipe(res)
  })
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'La API no responde.' })
    else res.end()
  })
  req.pipe(upstream)
})
if (existsSync(join(panelDir, 'index.html'))) {
  app.use(`${PANEL}/assets`, express.static(join(panelDir, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(PANEL, express.static(panelDir, { index: false, redirect: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-store') }))
  app.get([PANEL, `${PANEL}/*`], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    res.sendFile(join(panelDir, 'index.html'))
  })
} else {
  console.warn('El panel no está compilado (falta dist/index.html): /cms-edit no va a responder. Corré npm run build.')
}

// Los archivos con huella en el nombre no cambian: caché de un año.
app.use('/assets', express.static(join(dist, 'client', 'assets'), { immutable: true, maxAge: '1y' }))
app.use(express.static(join(dist, 'client'), { maxAge: '1h' }))

/** Lo único que el navegador puede mandar (POST) a la API pública: errores (ADR 0037) y visitas (ADR 0038). */
const PUBLIC_POSTS = new Set(['/api/public/client-error', '/api/public/hit'])
/** La cuenta de lector del sitio (§4): sus pedidos llevan la cookie y el origen, como los del panel. */
const READER_API = '/api/readers/'
/**
 * El aviso del medio de pago (§7.4): lo llama el proveedor desde internet, no el navegador. Se reenvía
 * tal cual (cuerpo y cabeceras de la firma) porque la API lo verifica; la dirección pública la registra
 * el medio en su configuración, así que tiene que entrar por acá.
 */
const PAYPAL_WEBHOOK = '/api/webhooks/paypal'
/** Cabeceras con las que el proveedor firma el aviso: sin ellas no se puede verificar (§7.4). */
const PAYPAL_SIGNATURE_HEADERS = ['paypal-transmission-id', 'paypal-transmission-time', 'paypal-transmission-sig', 'paypal-cert-url', 'paypal-auth-algo', 'correlation-id']

app.use('/api', (req, res) => {
  const path = req.originalUrl.split('?')[0]
  const reader = path.startsWith(READER_API)
  const webhook = path === PAYPAL_WEBHOOK
  const post = req.method === 'POST' && (PUBLIC_POSTS.has(path) || reader || webhook)
  const read = req.method === 'GET' || req.method === 'HEAD'
  if ((!req.originalUrl.startsWith('/api/public/') && !reader && !webhook) || (!read && !post)) {
    res.status(404).json({ error: 'No encontrado.' })
    return
  }
  // Sin cookies: la API pública no las necesita; la cuenta de lector sí (es su sesión). De lo que manda
  // el navegador pasan solo el tipo de contenido, el origen (la API lo controla), el navegador (para
  // descartar robots) y quién lo pidió.
  const pass = (k: string) => (typeof req.headers[k] === 'string' ? { [k]: req.headers[k] as string } : {})
  const headers = {
    accept: req.headers.accept ?? '*/*',
    ...(post || reader ? { ...pass('content-type'), ...pass('content-length'), ...pass('origin'), ...pass('user-agent'), 'x-forwarded-for': clientIp(req) } : {}),
    ...(reader ? pass('cookie') : {}),
    ...(webhook ? Object.assign({}, ...PAYPAL_SIGNATURE_HEADERS.map(pass)) : {}),
  }
  const upstream = request(
    { hostname: api.hostname, port: api.port, path: req.originalUrl, method: req.method, headers },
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
  if (post) req.pipe(upstream)
  else upstream.end()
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
