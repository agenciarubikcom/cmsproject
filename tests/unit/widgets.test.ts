// Widgets → módulos reutilizables (ADR 0021): conversión pura y migración de arranque.
import { beforeEach, describe, expect, it } from 'vitest'

// localStorage en memoria (la migración usa lib/localStore).
const mem = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = {
  localStorage: { getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null), setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size } },
}

const { convertWidgets, moduleIdForWidget } = await import('../../src/features/reutilizables/widgets')
const { createDemoModules } = await import('../../src/features/reutilizables/demo')
const { runWidgetsMigration } = await import('../../src/features/reutilizables/migration')
const { validateModule } = await import('../../src/features/reutilizables/model')
const { createDemoData, DEMO_WIDGET_MODULE_ID } = await import('../../src/features/portada/mockData')
const { plantillaLayout } = await import('../../src/features/portada/regionLayout')
const { STORAGE_KEYS } = await import('../../src/lib/storageKeys')

const NOW = '2026-10-18T12:00:00.000Z'
const base = { source: 'manual', section: '', offset: 0, count: 4, order: 'manual', style: 'normal', showCopete: true, showImage: true, showAuthor: false, showDate: false }

/** Portada v6 con la Home de ejemplo y el widget “Especial Deportes” (con un banner adentro). */
function v6Doc() {
  const d = createDemoData() as unknown as Record<string, any>
  d.schemaVersion = 6
  d.objects['obj-widget-deportes'] = { ...d.objects['obj-widget-deportes'], type: 'widget', widgetId: 'wdg-deportes', module: undefined }
  d.objects['obj-wdg-principal'] = { ...base, id: 'obj-wdg-principal', name: 'Principal', type: 'destacado', count: 1, style: 'imagen-grande' }
  d.objects['obj-wdg-mas'] = { ...base, id: 'obj-wdg-mas', name: 'Más deportes', type: 'listado', source: 'automatica', section: 'cat-005', count: 3, order: 'recientes', style: 'compacto', showImage: false }
  d.objects['obj-wdg-banner'] = { ...base, id: 'obj-wdg-banner', name: 'Banner del especial', type: 'banner', banner: { positionId: 'bnr-lateral' } }
  d.templates.push({ id: 'tpl-widget-deportes', description: 'Widget', plantillaId: 'dos-iguales', regionLayout: plantillaLayout('dos-iguales'), regions: { izquierda: ['obj-wdg-principal'], derecha: ['obj-wdg-mas', 'obj-wdg-banner'] } })
  d.pages.push({ id: 'wdg-deportes', kind: 'widget', name: 'Especial Deportes', slug: 'widget-especial-deportes', templateId: 'tpl-widget-deportes', color: 'verde', assignments: { 'obj-wdg-principal': [{ noteId: 'nota-010' }] } })
  return d
}

describe('conversión de widgets', () => {
  it('cada widget pasa a ser un módulo en grilla con sus notas fijas y la selección de sus automáticos', () => {
    const { doc, modules, report } = convertWidgets(v6Doc(), NOW)
    expect(modules).toHaveLength(1)
    const m = modules[0]
    expect([m.id, m.name, m.presentation]).toEqual([moduleIdForWidget('wdg-deportes'), 'Especial Deportes', 'grid'])
    const slots = m.grid!.slots
    expect(slots.map((s) => [s.layout.desktop.x, s.layout.desktop.w, s.noteId ?? null])).toEqual([[0, 6, 'nota-010'], [6, 6, null], [6, 6, null], [6, 6, null]])
    expect(slots[1].layout.variant).toBe('solo-texto')
    expect([m.news.selection.mode, m.news.selection.include.sections, m.news.selection.limit]).toEqual(['automatico', ['cat-005'], 4])
    expect(m.grid!.design.header.title.text).toBe('Especial Deportes')
    expect(m.grid!.design.appearance.backgroundColor).toBe('#e6f4ea')
    expect(validateModule(m, [])).toEqual({})
    expect(report.some((r) => r.includes('Banner del especial'))).toBe(true)
    const objects = doc.objects as Record<string, any>
    expect(objects['obj-widget-deportes']).toMatchObject({ type: 'modulo', module: { moduleId: m.id } })
    expect('widgetId' in objects['obj-widget-deportes']).toBe(false)
    expect((doc.pages as any[]).some((p) => p.kind === 'widget')).toBe(false)
    expect((doc.templates as any[]).some((t) => t.id === 'tpl-widget-deportes')).toBe(false)
    expect(objects['obj-wdg-principal']).toBeUndefined()
  })
  it('sin widgets no cambia nada; un objeto widget sin widget queda como módulo sin elegir', () => {
    const plain = createDemoData() as unknown as Record<string, unknown>
    expect(convertWidgets(plain, NOW).doc).toBe(plain)
    const d = v6Doc()
    d.objects['obj-widget-deportes'].widgetId = 'no-existe'
    const r = convertWidgets(d, NOW)
    expect((r.doc.objects as any)['obj-widget-deportes'].module.moduleId).toBe('')
  })
  it('el módulo de ejemplo es el widget de ejemplo convertido (y la Portada de ejemplo lo usa)', () => {
    const [demo] = createDemoModules(NOW)
    expect(demo.id).toBe(DEMO_WIDGET_MODULE_ID)
    expect(createDemoData().objects['obj-widget-deportes']).toMatchObject({ type: 'modulo', module: { moduleId: DEMO_WIDGET_MODULE_ID } })
  })
})

describe('migración de arranque', () => {
  const env = (data: unknown) => JSON.stringify({ tenantId: 'tenant-demo', savedAt: NOW, data })
  const read = (key: string) => JSON.parse(mem.get(key)!).data
  beforeEach(() => mem.clear())
  it('guarda los módulos convertidos, deja Portada al día sin widgets y hace copia previa; es idempotente', () => {
    mem.set(STORAGE_KEYS.portada, env(v6Doc()))
    mem.set(STORAGE_KEYS.modulos, env({ schemaVersion: 1, modules: [], placements: [] }))
    const r = runWidgetsMigration(NOW)
    expect([r.converted, r.errors]).toEqual([['Especial Deportes'], []])
    const p = read(STORAGE_KEYS.portada)
    expect([p.schemaVersion, 'pendingModules' in p, p.pages.some((x: any) => x.kind === 'widget')]).toEqual([9, false, false])
    expect(read(STORAGE_KEYS.modulos).modules.map((m: any) => m.id)).toEqual([moduleIdForWidget('wdg-deportes')])
    expect([...mem.keys()].filter((k) => k.includes('respaldo') || k.includes('backup') || k.includes('cuarentena')).length).toBeGreaterThan(0)
    const again = runWidgetsMigration(NOW)
    expect(again.converted).toEqual([])
    expect(read(STORAGE_KEYS.modulos).modules).toHaveLength(1)
  })
  it('Portada de ejemplo sin guardar: si la biblioteca está guardada sin el módulo de ejemplo, se suma', () => {
    mem.set(STORAGE_KEYS.modulos, env({ schemaVersion: 1, modules: [], placements: [] }))
    runWidgetsMigration(NOW)
    expect(read(STORAGE_KEYS.modulos).modules.map((m: any) => m.id)).toEqual([DEMO_WIDGET_MODULE_ID])
  })
})
