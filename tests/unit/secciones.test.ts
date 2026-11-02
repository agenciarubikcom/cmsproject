// Diseño de secciones (ADR 0020): plantillas de sección, herencia por categoría, migración de los
// datos guardados y noticias de la sección.
import { describe, expect, it } from 'vitest'
import type { Note } from '../../src/features/contenidos/types'
import { normalizeTemplate, regionElements, resolveSectionTemplate } from '../../src/features/notetemplates/model'
import { createDemoNoteTemplates, createPresetTemplates } from '../../src/features/notetemplates/presets'
import { sectionListNotes, sectionSubject } from '../../src/features/notetemplates/section'
import { normalizeTemplatesData } from '../../src/features/notetemplates/storage'
import type { NoteTemplate } from '../../src/features/notetemplates/types'
import { normalizeCategory } from '../../src/features/taxonomy/model'
import type { Category } from '../../src/features/taxonomy/types'

const NOW = '2026-10-18T12:00:00.000Z'
const cat = (id: string, parentId: string | null = null, templateId?: string): Category => ({ id, name: id.toUpperCase(), slug: id, description: '', image: '', imageAlt: '', parentId, active: true, sortOrder: 0, seoTitle: '', seoDescription: '', ...(templateId ? { templateId } : {}), createdAt: NOW, updatedAt: NOW })
const demo = createDemoNoteTemplates(NOW)
const tpl = (id: string) => demo.templates.find((t) => t.id === id)!

describe('plantilla de cada sección', () => {
  const cats = [cat('deportes', null, 'st-tarjetas'), cat('futbol', 'deportes'), cat('ciudad'), cat('barrios', 'ciudad', 'st-estandar')]
  it('propia, heredada de la superior o la predeterminada', () => {
    const r = (id: string) => resolveSectionTemplate(id, cats, demo.templates, demo.defaultSectionId)!
    expect([r('deportes').template.id, r('deportes').source]).toEqual(['st-tarjetas', 'propia'])
    expect([r('futbol').template.id, r('futbol').source, r('futbol').from?.id]).toEqual(['st-tarjetas', 'heredada', 'deportes'])
    expect([r('ciudad').template.id, r('ciudad').source]).toEqual(['st-estandar', 'predeterminada'])
    expect(r('barrios').source).toBe('propia')
  })
  it('una plantilla inactiva, eliminada o de nota no se usa: se hereda', () => {
    const inactive = demo.templates.map((t) => (t.id === 'st-tarjetas' ? { ...t, active: false } : t))
    expect(resolveSectionTemplate('futbol', cats, inactive, demo.defaultSectionId)!.source).toBe('predeterminada')
    expect(resolveSectionTemplate('x', [cat('x', null, 'nt-estandar')], demo.templates, demo.defaultSectionId)!.template.id).toBe('st-estandar')
    expect(resolveSectionTemplate('x', [cat('x', null, 'no-existe')], demo.templates, demo.defaultSectionId)!.source).toBe('predeterminada')
  })
  it('no entra en ciclo con datos alterados', () => {
    const loop = [cat('a', 'b'), cat('b', 'a')]
    expect(resolveSectionTemplate('a', loop, demo.templates, demo.defaultSectionId)!.source).toBe('predeterminada')
  })
  it('la categoría guarda la plantilla elegida (y descarta ids inválidos)', () => {
    expect(normalizeCategory({ ...cat('a'), templateId: 'st-tarjetas' }, NOW)!.templateId).toBe('st-tarjetas')
    expect(normalizeCategory({ ...cat('a'), templateId: '<x>' }, NOW)!.templateId).toBeUndefined()
  })
})

describe('plantillas de sección guardadas', () => {
  it('una plantilla de sección no admite elementos de nota (y una de nota, no los de sección)', () => {
    const raw = { ...tpl('st-estandar'), regions: [{ id: 'r', columns: [{ id: 'c', span: 12, elements: [{ id: 'a', type: 'cuerpo' }, { id: 'b', type: 'seccion-listado' }, { id: 'c2', type: 'banner' }] }] }] }
    expect(regionElements(normalizeTemplate(raw, NOW)!.regions[0]).map((e) => e.type)).toEqual(['seccion-listado', 'banner'])
    const note = normalizeTemplate({ ...raw, pageType: 'articulo' }, NOW)!
    expect(regionElements(note.regions[0]).map((e) => e.type)).toEqual(['cuerpo', 'banner'])
  })
  it('lo guardado antes (v2, sin secciones) suma las plantillas de sección sin tocar las de nota', () => {
    const v2 = { schemaVersion: 2, templates: createPresetTemplates(NOW), defaultId: 'nt-lateral' }
    const d = normalizeTemplatesData(JSON.parse(JSON.stringify(v2)), NOW)!
    expect(d.templates.filter((t) => t.pageType === 'articulo').map((t) => t.id)).toEqual(v2.templates.map((t) => t.id))
    expect([d.defaultId, d.defaultSectionId, d.templates.filter((t) => t.pageType === 'seccion').length]).toEqual(['nt-lateral', 'st-estandar', 2])
  })
  it('las predeterminadas son de su clase y quedan activas', () => {
    const d = normalizeTemplatesData({ ...demo, defaultId: 'st-tarjetas', defaultSectionId: 'nt-estandar', templates: demo.templates.map((t) => ({ ...t, active: false })) }, NOW)!
    expect(d.templates.find((t) => t.id === d.defaultId)!.pageType).toBe('articulo')
    expect(d.templates.find((t) => t.id === d.defaultSectionId)!.pageType).toBe('seccion')
    expect([d.defaultId, d.defaultSectionId].every((id) => d.templates.find((t) => t.id === id)!.active)).toBe(true)
  })
})

describe('noticias de la sección', () => {
  const cats = [cat('deportes'), cat('futbol', 'deportes'), cat('ciudad')]
  const n = (id: string, categoryId: string, day: number, status = 'publicada'): Note => ({ id, title: id, categoryId, date: `2026-10-${String(day).padStart(2, '0')}T10:00:00.000Z`, status } as unknown as Note)
  const notes = [n('d1', 'deportes', 9), n('f1', 'futbol', 8), n('d2', 'deportes', 7), n('c1', 'ciudad', 6), n('d3', 'deportes', 5, 'borrador'), n('f2', 'futbol', 4)]
  const NOWMS = Date.parse('2026-10-18T00:00:00Z')
  const subject = sectionSubject('deportes', cats)!
  const list = (config: Partial<NoteTemplate['regions'][number]['columns'][number]['elements'][number]['config']>, shown: number) => sectionListNotes(subject, notes, { includeSubsections: true, skip: 0, ...config }, shown, NOWMS)
  it('sujeto: superiores, subsecciones activas y descendientes', () => {
    expect([subject.ancestors.length, subject.children.map((c) => c.id), subject.withDescendants]).toEqual([0, ['futbol'], ['deportes', 'futbol']])
    expect(sectionSubject('futbol', cats)!.ancestors.map((c) => c.id)).toEqual(['deportes'])
  })
  it('solo publicadas, las más recientes, con o sin subsecciones', () => {
    expect(list({}, 10).items.map((x) => x.id)).toEqual(['d1', 'f1', 'd2', 'f2'])
    expect(list({ includeSubsections: false }, 10).items.map((x) => x.id)).toEqual(['d1', 'd2'])
  })
  it('por tandas (“Ver más”) y salteando las primeras', () => {
    expect(list({}, 2)).toMatchObject({ more: true })
    expect(list({}, 2).items.map((x) => x.id)).toEqual(['d1', 'f1'])
    expect(list({}, 4).more).toBe(false)
    expect(list({ skip: 1 }, 2).items.map((x) => x.id)).toEqual(['f1', 'd2'])
  })
})
