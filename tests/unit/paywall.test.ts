// Paywall editorial (§8): las reglas puras del acceso y la API pública que entrega el cuerpo (completo
// o su vista previa) según el derecho local del lector. El muro nunca consulta al proveedor de pago
// (§14). Cubre la matriz de autorización de §8.3 y la protección real del contenido de §8.4.
import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEFAULT_PREVIEW_PARAGRAPHS, isRestricted, NOTE_ACCESS_MESSAGE_MAX, noteAccessOf, noteAccessProblem, normalizeNoteAccess, previewDoc } from '../../src/features/contenidos/paywall'
import { plainText } from '../../src/features/contenidos/selectors'
import type { StoredNote } from '../../src/features/contenidos/types'
import { startTestApi } from '../helpers/apiApp'

const COOKIE = 'reader_session'
const pass = () => `Prueba${randomBytes(6).toString('hex')}9`
const paragraphsDoc = (n: number) => ({ type: 'doc' as const, content: Array.from({ length: n }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Párrafo ${i + 1}` }] })) })

describe('reglas del acceso al contenido', () => {
  it('lo ausente o alterado cae en abierto: las notas anteriores no quedan bloqueadas', () => {
    expect(noteAccessOf({})).toEqual({ type: 'free', planId: '', previewParagraphs: DEFAULT_PREVIEW_PARAGRAPHS, message: '' })
    expect(normalizeNoteAccess({ type: 'de-pago' }).type).toBe('free')
    expect(isRestricted({})).toBe(false)
    expect(isRestricted({ access: { type: 'subscription', planId: '', previewParagraphs: 2, message: '' } })).toBe(true)
  })

  it('el mensaje propio del muro se recorta y se limpia', () => {
    expect(normalizeNoteAccess({ type: 'registered', message: '  Sumate  ' }).message).toBe('Sumate')
    expect(normalizeNoteAccess({ type: 'registered', message: 'x'.repeat(500) }).message).toHaveLength(NOTE_ACCESS_MESSAGE_MAX)
  })

  it('la cantidad de párrafos de la vista previa queda dentro del rango', () => {
    expect(normalizeNoteAccess({ type: 'registered', previewParagraphs: 0 }).previewParagraphs).toBe(1)
    expect(normalizeNoteAccess({ type: 'registered', previewParagraphs: 99 }).previewParagraphs).toBe(10)
  })

  it('la vista previa recorta el cuerpo a sus primeros bloques, sin tocar el original', () => {
    const doc = paragraphsDoc(4)
    expect(previewDoc(doc).content).toHaveLength(DEFAULT_PREVIEW_PARAGRAPHS)
    expect(previewDoc(doc, 3).content).toHaveLength(3)
    expect(doc.content).toHaveLength(4)
  })

  it('si la nota pide un plan, tiene que seguir existiendo', () => {
    const access = { type: 'subscription' as const, planId: 'p1', previewParagraphs: 2, message: '' }
    expect(noteAccessProblem(access, new Set(['p1']))).toBeNull()
    expect(noteAccessProblem(access, new Set(['otro']))).toMatch(/ya no existe/)
    expect(noteAccessProblem({ ...access, planId: '' }, new Set())).toBeNull()
  })
})

const planBody = (over: Record<string, unknown> = {}) => ({
  name: 'Socio digital',
  slug: `socio-${randomBytes(3).toString('hex')}`,
  description: 'Acceso completo al sitio',
  price: 990,
  currency: 'USD',
  billingInterval: 'month',
  billingIntervalCount: 1,
  benefits: ['Sin límite de notas'],
  providerPlanId: 'P-DEMO-1',
  isActive: true,
  sortOrder: 1,
  ...over,
})

describe('API: paywall del contenido', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
  }, 60_000)
  afterAll(async () => t?.close())

  /** Alta de lector + confirmación del mail: devuelve su cookie de sesión. */
  async function nuevoLector(): Promise<string> {
    const email = `lector-${randomBytes(4).toString('hex')}@ejemplo.com`
    const password = pass()
    const body = { firstName: 'Ana', lastName: 'Pérez', email, password, passwordConfirm: password, acceptTerms: true, acceptPrivacy: true, marketingConsent: false }
    expect((await t.req('POST', '/api/readers/register', { body })).statusCode).toBe(200)
    const messages = (await t.req('GET', '/api/dev/mailbox')).json().messages as { to: string; purpose: string; link: string }[]
    const token = new URL(messages.find((m) => m.to === email && m.purpose === 'verify_email')!.link).searchParams.get('token') ?? ''
    const res = await t.req('POST', '/api/readers/verify-email', { body: { token } })
    const c = res.cookies.find((x) => x.name === COOKIE)
    return c ? `${COOKIE}=${c.value}` : ''
  }

  /** Una noticia publicada y viva, con cuerpo de varios párrafos, lista para editar. */
  async function publicada(): Promise<{ note: StoredNote; version: number }> {
    const { notes, versions } = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    const note = notes.find((n) => n.status === 'publicada' && Date.parse(n.date) <= Date.now() && (n.body.content ?? []).length > 2)!
    return { note, version: versions[note.id] }
  }

  async function guardar(note: StoredNote, version: number): Promise<void> {
    const res = await t.req('PATCH', '/api/notes', { cookie: owner, body: { upserts: [{ item: note, baseVersion: version }], deletes: [] } })
    expect(res.statusCode).toBe(200)
  }

  const contenido = (slug: string, cookie?: string) =>
    t.req('GET', `/api/public/notes/${slug}`, cookie ? { cookie } : {}).then((r) => ({ status: r.statusCode, view: r.json() as { granted: boolean; reason: string; access: string; message: string; body: { content?: unknown[] }; liveblog?: { entries: unknown[] } } }))

  it('el sitio no lleva el cuerpo de las notas; sale por la ruta del paywall', async () => {
    const site = (await t.req('GET', '/api/public/site')).json() as { notes: StoredNote[] }
    expect(site.notes.length).toBeGreaterThan(0)
    // Ninguna nota del listado viaja con cuerpo, bloques ni actualizaciones de vivo (§8.4).
    expect(site.notes.every((n) => plainText(n.body) === '')).toBe(true)
    expect(site.notes.every((n) => n.embeds === undefined)).toBe(true)
    expect(site.notes.every((n) => (n.liveblog?.entries ?? []).length === 0)).toBe(true)

    const libre = site.notes.find((n) => !n.access || n.access.type === 'free')!
    const { view } = await contenido(libre.slug)
    expect(view).toMatchObject({ granted: true, reason: '', access: 'free' })
    expect((view.body.content ?? []).length).toBeGreaterThan(0)

    expect((await t.req('GET', '/api/public/notes/no-existe')).statusCode).toBe(404)
  })

  it('solo para registrados: sin sesión llega la vista previa; con sesión, el cuerpo completo', async () => {
    const { note, version } = await publicada()
    const total = note.body.content!.length
    await guardar({ ...note, access: { type: 'registered', planId: '', previewParagraphs: 1, message: '' } }, version)

    const anon = await contenido(note.slug)
    expect(anon.view).toMatchObject({ granted: false, reason: 'sesion', access: 'registered' })
    expect(anon.view.body.content).toHaveLength(1)

    const lector = await nuevoLector()
    const conSesion = await contenido(note.slug, lector)
    expect(conSesion.view.granted).toBe(true)
    expect(conSesion.view.body.content).toHaveLength(total)
  })

  it('solo para suscriptores: el acceso depende del plan vigente (§8.3)', async () => {
    const planA = (await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody() })).json().plan as { id: string }
    const planB = (await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody() })).json().plan as { id: string }
    const { note, version } = await publicada()
    await guardar({ ...note, access: { type: 'subscription', planId: planA.id, previewParagraphs: 1, message: '' } }, version)

    // Visitante: vista previa y aviso de inicio de sesión.
    const anon = await contenido(note.slug)
    expect(anon.view).toMatchObject({ granted: false, reason: 'sesion', access: 'subscription' })
    expect(anon.view.body.content).toHaveLength(1)

    // Lector con sesión y sin suscripción: el aviso pasa a ser de suscripción.
    const lector = await nuevoLector()
    expect((await contenido(note.slug, lector)).view).toMatchObject({ granted: false, reason: 'suscripcion' })

    // Suscribe al plan B: la nota pide el A, así que todavía no alcanza.
    const ref = new URL((await t.req('POST', '/api/readers/subscription', { cookie: lector, body: { planId: planB.id } })).json().approvalUrl as string).searchParams.get('ref')!
    await t.req('POST', '/api/readers/subscription/simulado', { cookie: lector, body: { reference: ref, decision: 'aprobar' } })
    expect((await contenido(note.slug, lector)).view).toMatchObject({ granted: false, reason: 'suscripcion' })

    // Cambia la nota al plan B: ahora sí, el cuerpo completo.
    const { note: actual, version: v2 } = await publicada()
    await guardar({ ...actual, access: { type: 'subscription', planId: planB.id, previewParagraphs: 1, message: '' } }, v2)
    const conPlan = await contenido(actual.slug, lector)
    expect(conPlan.view.granted).toBe(true)
    expect(conPlan.view.body.content).toHaveLength(actual.body.content!.length)
  })

  it('una cobertura en vivo protegida no entrega sus actualizaciones', async () => {
    const { note, version } = await publicada()
    const entrada = {
      id: 'live-1',
      headline: 'Primera hora',
      body: paragraphsDoc(1),
      publishedAt: '2026-10-01T10:00:00.000Z',
      updatedAt: '2026-10-01T10:00:00.000Z',
      authorIds: [],
      status: 'published',
      pinToTop: false,
    }
    const liveblog = { kind: 'general', status: 'live', startsAt: '', endsAt: '', location: '', virtualUrl: '', homeTeam: '', awayTeam: '', palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' }, entries: [entrada] }
    await guardar({ ...note, contentType: 'liveblog', liveblog, access: { type: 'registered', planId: '', previewParagraphs: 1, message: '' } }, version)

    // Sin sesión: la cobertura no deja ver ninguna actualización.
    expect((await contenido(note.slug)).view.liveblog?.entries).toHaveLength(0)

    // Con sesión: se entregan las actualizaciones.
    const lector = await nuevoLector()
    expect((await contenido(note.slug, lector)).view.liveblog?.entries).toHaveLength(1)
  })
})
