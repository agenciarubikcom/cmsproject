// `/healthz` (ADR 0037): para un monitor externo (UptimeRobot, Cloudflare). Responde 200 si el sitio, la API y
// la base andan; si no, 503 con qué falla en pocas palabras (sin datos internos). Nunca en caché.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const API_URL = env.API_URL ?? 'http://127.0.0.1:3001'

export async function loader() {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  try {
    const res = await fetch(`${API_URL}/api/healthz`, { signal: AbortSignal.timeout(4000) })
    const body = (await res.json().catch(() => ({}))) as { problems?: string[] }
    if (res.ok) return new Response(JSON.stringify({ status: 'ok' }), { headers })
    return new Response(JSON.stringify({ status: 'error', problems: body.problems ?? ['La API no responde bien.'] }), { status: 503, headers })
  } catch {
    return new Response(JSON.stringify({ status: 'error', problems: ['La API no responde.'] }), { status: 503, headers })
  }
}
