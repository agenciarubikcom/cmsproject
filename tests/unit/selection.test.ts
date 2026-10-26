// Motor de selección (ADR 0009 y 0012). En estos datos, los ids de categoría y tag coinciden con sus nombres.
import { check } from './check'
import { selectNotes, defaultSelection, normalizeSelection, CONTEXT_VALUE, type SelectionConfig } from '../../src/features/contenidos/selection'
import type { Note } from '../../src/features/contenidos/types'
const base = { volanta: '', copete: '', body: { type: 'doc' as const }, image: '', imageAlt: '', imageCredit: '', slug: '', seo: { title: '', description: '' }, createdAt: '2026-01-01T00:00:00Z' }
const n = (id: string, author: string, section: string, tags: string[], date: string, status: Note['status'] = 'publicada', updatedAt = date): Note => ({ ...base, id, title: id, author, section, tags, categoryId: section, tagIds: tags, date, status, updatedAt })
const NOW = Date.parse('2026-10-12T12:00:00Z')
const notes: Note[] = [
  n('a', 'Ana', 'Ciudad', ['agua', 'obras'], '2026-10-10T10:00:00Z', 'publicada', '2026-10-01T00:00:00Z'),
  n('b', 'Bruno', 'Economía', ['agua'], '2026-10-11T10:00:00Z'),
  n('c', 'Ana', 'Economía', ['obras'], '2026-10-09T10:00:00Z', 'publicada', '2026-10-12T09:00:00Z'),
  n('d', 'Carla', 'Ciudad', ['agua', 'obras', 'clima'], '2026-10-08T10:00:00Z'),
  n('e', 'Bruno', 'Ciudad', ['clima'], '2026-10-07T10:00:00Z', 'borrador'),
  n('f', 'Ana', 'Ciudad', ['agua'], '2026-10-12T11:00:00Z', 'programada'), // ya llegó
  n('g', 'Ana', 'Ciudad', ['agua'], '2026-12-01T00:00:00Z', 'programada'), // futura
  n('h', 'Ana', 'Deportes', ['agua'], '2026-10-06T10:00:00Z', 'revision'),
]
const ids = (r: ReturnType<typeof selectNotes>) => r.items.map((i) => i.note.id).join(',')
const cfg = (p: Partial<SelectionConfig>): SelectionConfig => ({ ...defaultSelection('automatico', 10), ...p, include: { authors: [], sections: [], tags: [], ...(p.include ?? {}) }, exclude: { authors: [], sections: [], tags: [], ...(p.exclude ?? {}) } })

check(ids(selectNotes(notes, cfg({}), { now: NOW })) === 'f,b,a,c,d', 'automático: solo publicadas (y programadas vencidas), más recientes primero')
check(ids(selectNotes(notes, cfg({ include: { authors: ['Ana'] } as never }), { now: NOW })) === 'f,a,c', 'filtra por autor')
check(ids(selectNotes(notes, cfg({ include: { authors: ['Ana', 'Carla'] } as never }), { now: NOW })) === 'f,a,c,d', 'varios autores (alguno)')
check(ids(selectNotes(notes, cfg({ include: { sections: ['Economía'] } as never }), { now: NOW })) === 'b,c', 'filtra por sección')
check(ids(selectNotes(notes, cfg({ include: { tags: ['agua', 'obras'] } as never, tagsMatch: 'any' }), { now: NOW })) === 'f,b,a,c,d', 'tags ANY')
check(ids(selectNotes(notes, cfg({ include: { tags: ['agua', 'obras'] } as never, tagsMatch: 'all' }), { now: NOW })) === 'a,d', 'tags ALL (resultado distinto a ANY)')
check(ids(selectNotes(notes, cfg({ include: { sections: ['Ciudad'] } as never, exclude: { authors: ['Ana'] } as never }), { now: NOW })) === 'd', 'la exclusión prevalece sobre la inclusión')
check(ids(selectNotes(notes, cfg({ exclude: { tags: ['clima', 'obras'] } as never }), { now: NOW })) === 'f,b', 'excluir varios tags')
check(ids(selectNotes(notes, cfg({ include: { authors: ['ana'], sections: ['ciudad'] } as never }), { now: NOW })) === 'f,a', 'comparación sin distinguir mayúsculas')
check(ids(selectNotes(notes, cfg({ limit: 2 }), { now: NOW })) === 'f,b', 'límite en automático')
check(ids(selectNotes(notes, cfg({ offset: 1, limit: 2 }), { now: NOW })) === 'b,a', 'desplazamiento')
check(ids(selectNotes(notes, cfg({ order: 'actualizacion-desc' }), { now: NOW })) === 'f,c,b,d,a', 'orden por actualización')
check(ids(selectNotes(notes, cfg({ order: 'publicacion-asc' }), { now: NOW })) === 'd,c,a,b,f', 'orden por publicación ascendente')
// manual
check(ids(selectNotes(notes, cfg({ mode: 'manual' }), { now: NOW, pinned: ['d', 'e', 'a'] })) === 'd,e,a', 'manual: respeta el orden editorial (y muestra borradores en el editor)')
check(ids(selectNotes(notes, cfg({ mode: 'manual' }), { now: NOW, pinned: ['d', 'e', 'a'], liveOnlyPinned: true })) === 'd,a', 'manual en el sitio: solo publicadas')
check(ids(selectNotes(notes, cfg({ mode: 'manual', limit: 2 }), { now: NOW, pinned: ['d', 'a', 'b'] })) === 'd,a', 'límite en manual')
check(ids(selectNotes(notes, cfg({ mode: 'manual' }), { now: NOW, pinned: ['d', 'd', 'zz'] })) === 'd', 'manual sin duplicados y sin notas inexistentes')
// mixto
const mix = selectNotes(notes, cfg({ mode: 'mixto', limit: 4 }), { now: NOW, pinned: ['d', 'a'] })
check(ids(mix) === 'd,a,f,b' && mix.items.map((i) => i.pinned).join() === 'true,true,false,false', 'mixto: fijadas en su orden y completa sin duplicados')
check(ids(selectNotes(notes, cfg({ mode: 'mixto', limit: 2 }), { now: NOW, pinned: ['d', 'a', 'c'] })) === 'd,a', 'límite en mixto')
const mixEx = selectNotes(notes, cfg({ mode: 'mixto', limit: 4, exclude: { authors: ['Carla'] } as never }), { now: NOW, pinned: ['d', 'a'] })
check(ids(mixEx) === 'a,f,b,c' && mixEx.skipped[0].reason.includes('autor excluido'), 'mixto: las exclusiones también se aplican a las fijadas (con motivo)')
check(ids(selectNotes(notes, cfg({ mode: 'mixto', limit: 3, pinnedIgnoreExclusions: true, exclude: { authors: ['Carla'] } as never }), { now: NOW, pinned: ['d'] })) === 'd,f,b', 'mixto: excepción editorial explícita')
// contexto
const rel = selectNotes(notes, cfg({ include: { tags: [CONTEXT_VALUE] } as never }), { now: NOW, context: { tagIds: ['clima'], excludeNoteIds: ['d'] } })
check(ids(rel) === '', 'contexto: tags de la nota (la propia nota no se repite)')
check(ids(selectNotes(notes, cfg({ include: { sections: [CONTEXT_VALUE] } as never }), { now: NOW, context: { categoryId: 'Economía' } })) === 'b,c', 'contexto: sección de la página')
check(ids(selectNotes(notes, cfg({ include: { sections: [CONTEXT_VALUE] } as never }), { now: NOW, context: {} })) === '', 'contexto ausente: no amplía a “todas”')
check(ids(selectNotes([], cfg({}), { now: NOW })) === '' && ids(selectNotes(notes, cfg({ include: { tags: ['nada'] } as never }), { now: NOW })) === '', 'sin resultados: no falla')
const weird = [{ ...notes[0], tags: undefined, tagIds: undefined, categoryId: undefined, author: undefined } as unknown as Note]
check(ids(selectNotes(weird, cfg({ include: { tags: ['agua'] } as never }), { now: NOW })) === '' && ids(selectNotes(weird, cfg({}), { now: NOW })) === 'a', 'campos ausentes se tratan de forma segura')
const before = JSON.stringify(notes); selectNotes(notes, cfg({ mode: 'mixto' }), { now: NOW, pinned: ['a'] })
check(JSON.stringify(notes) === before, 'no modifica las noticias')
const nz = normalizeSelection({ mode: 'raro', include: { authors: ['Ana', 'Ana', 3] }, limit: 999 })
check(nz.mode === 'automatico' && nz.include.authors.join() === 'Ana' && nz.limit === 20 && nz.exclude.tags.length === 0, 'normaliza configuraciones viejas o alteradas')
// completar con las últimas
const fillR = selectNotes(notes, cfg({ include: { sections: ['Economía'] } as never, limit: 4, fillWithLatest: true }), { now: NOW })
check(ids(fillR) === 'b,c,f,a' && fillR.items.map((i) => Boolean(i.filler)).join() === 'false,false,true,true', 'completar: primero las que cumplen, después las últimas publicadas (marcadas)')
check(ids(selectNotes(notes, cfg({ include: { sections: ['Economía'] } as never, exclude: { authors: ['Ana'] } as never, limit: 5, fillWithLatest: true }), { now: NOW })) === 'b,d', 'completar respeta las exclusiones y solo publicadas')
check(ids(selectNotes(notes, cfg({ include: { sections: ['Economía'] } as never, limit: 4 }), { now: NOW })) === 'b,c' && normalizeSelection({}).fillWithLatest === false, 'sin “completar” (predeterminado) no agrega nada')
check(ids(selectNotes(notes, cfg({ mode: 'manual', limit: 4, fillWithLatest: true }), { now: NOW, pinned: ['d'] })) === 'd', 'manual: completar no aplica')
