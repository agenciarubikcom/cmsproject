// Cambiar una nota por otra en el mismo lugar (Modo Contenido): posición y presentación se conservan.
import { describe, expect, it } from 'vitest'
import { createDemoData } from '../../src/features/portada/mockData'
import { portadaReducer } from '../../src/features/portada/reducer'
import { validateReplaceNote } from '../../src/features/portada/selectors'
import type { PortadaData } from '../../src/features/portada/types'

const home = (d: PortadaData) => d.pages.find((p) => p.slug === 'home')!

describe('cambiar nota', () => {
  it('en un listado: misma posición; se descartan textos propios y ocultos de la nota anterior', () => {
    const d0 = createDemoData() as PortadaData
    const page = home(d0)
    const withTexts = portadaReducer(d0, { type: 'updateItem', pageId: page.id, objectId: 'obj-destacadas', noteId: 'nota-003', patch: { tituloPortada: 'Propio', hideCopete: true } })
    const d1 = portadaReducer(withTexts, { type: 'replaceNote', pageId: page.id, objectId: 'obj-destacadas', fromNoteId: 'nota-003', toNoteId: 'nota-010' })
    expect(home(d1).assignments['obj-destacadas']).toEqual([{ noteId: 'nota-002' }, { noteId: 'nota-010' }, { noteId: 'nota-013' }])
    // Lo demás no cambia.
    expect(home(d1).assignments['obj-apertura']).toEqual(page.assignments['obj-apertura'])
  })

  it('en una grilla: conserva el id y la presentación (celda, variante)', () => {
    const d0 = createDemoData() as PortadaData
    const page = home(d0)
    const items = page.assignments['obj-grilla-home']
    const target = items[1]
    const d1 = portadaReducer(d0, { type: 'replaceNote', pageId: page.id, objectId: 'obj-grilla-home', fromNoteId: target.noteId, toNoteId: 'nota-020' })
    const after = home(d1).assignments['obj-grilla-home'][1]
    expect(after).toEqual({ id: target.id, layout: target.layout, noteId: 'nota-020' })
    expect(home(d1).assignments['obj-grilla-home'].map((i) => i.id)).toEqual(items.map((i) => i.id))
  })

  it('conserva el tamaño del título elegido para el lugar', () => {
    const d0 = createDemoData() as PortadaData
    const page = home(d0)
    const sized = portadaReducer(d0, { type: 'updateItem', pageId: page.id, objectId: 'obj-destacadas', noteId: 'nota-003', patch: { titleSize: 'grande', tituloPortada: 'Propio' } })
    const d1 = portadaReducer(sized, { type: 'replaceNote', pageId: page.id, objectId: 'obj-destacadas', fromNoteId: 'nota-003', toNoteId: 'nota-010' })
    expect(home(d1).assignments['obj-destacadas'][1]).toEqual({ noteId: 'nota-010', titleSize: 'grande' })
  })

  it('valida: solo fijadas, no repetir en el bloque, no la misma', () => {
    const d0 = createDemoData() as PortadaData
    const page = home(d0)
    expect(validateReplaceNote(d0, page, 'obj-destacadas', 'nota-003', 'nota-010')).toBeNull()
    expect(validateReplaceNote(d0, page, 'obj-destacadas', 'nota-003', 'nota-002')).toMatch(/ya está/)
    expect(validateReplaceNote(d0, page, 'obj-destacadas', 'nota-003', 'nota-003')).toMatch(/misma/)
    expect(validateReplaceNote(d0, page, 'obj-ultimas', 'nota-001', 'nota-010')).toMatch(/automáticamente/)
    expect(validateReplaceNote(d0, page, 'no-existe', 'nota-001', 'nota-010')).toMatch(/no existe/)
  })
})

describe('cabecera y pie del sitio en el template', () => {
  it('se ven por defecto y el diseño puede deshabilitarlos', () => {
    const d0 = createDemoData() as PortadaData
    expect(d0.templates.every((t) => t.showHeader !== false && t.showFooter !== false)).toBe(true)
    const d1 = portadaReducer(d0, { type: 'updateTemplate', templateId: 'tpl-home', showHeader: false, showFooter: false })
    const t = d1.templates.find((x) => x.id === 'tpl-home')!
    expect(t.showHeader).toBe(false)
    expect(t.showFooter).toBe(false)
  })

  it('un template nuevo nace con cabecera y pie visibles', () => {
    const d0 = createDemoData() as PortadaData
    const d1 = portadaReducer(d0, { type: 'createTemplate', newId: 'tpl-x', description: 'Nuevo', plantillaId: 'dos-columnas' })
    const t = d1.templates.find((x) => x.id === 'tpl-x')!
    expect(t.showHeader).toBe(true)
    expect(t.showFooter).toBe(true)
  })
})
