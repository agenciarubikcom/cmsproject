// Plantillas de notas: modelo, normalización y copias (ADR 0010).
import { check } from './check'
import { canonicalJson, allElements, cloneTemplate, duplicateElement, duplicateRegion, findElement, fitSpans, moveElement, normalizeTemplate, removeElement, updateElement, insertElement, createElement } from '../../src/features/notetemplates/model'
import { createDemoNoteTemplates } from '../../src/features/notetemplates/presets'
import { normalizeTemplatesData } from '../../src/features/notetemplates/storage'
import { scaleFont } from '../../src/features/notetemplates/styles'
const NOW = '2026-10-12T00:00:00.000Z'
let n = 0; const mk = (p: string) => `${p}-x${++n}`
const demo = createDemoNoteTemplates(NOW)
check(demo.templates.filter((t) => t.pageType === 'articulo').length === 4 && demo.templates.filter((t) => t.pageType === 'seccion').length === 2 && demo.defaultId === 'nt-estandar' && demo.defaultSectionId === 'st-estandar', 'presets: 4 plantillas de nota y 2 de sección, con sus predeterminadas')
const round = normalizeTemplatesData(JSON.parse(JSON.stringify(demo)), NOW)!
check(JSON.stringify(round.templates) === JSON.stringify(demo.templates), 'presets: guardar y leer no cambia nada (ya normalizados)')
check(demo.templates.every((t) => t.showHeader && t.showFooter), 'presets: la cabecera y el pie del sitio se ven por defecto')
check(normalizeTemplate({ id: 'ch', showHeader: false, showFooter: false, regions: [] }, NOW)!.showHeader === false && normalizeTemplate({ id: 'ch', showHeader: false, showFooter: false, regions: [] }, NOW)!.showFooter === false, 'plantilla: el diseño puede deshabilitar la cabecera y el pie')
check(normalizeTemplate({ id: 'ch', regions: [] }, NOW)!.showHeader && normalizeTemplate({ id: 'ch', regions: [] }, NOW)!.showFooter, 'plantilla: sin datos guardados, cabecera y pie visibles')
const allIds = (t: any) => t.regions.flatMap((r: any) => [r.id, ...r.columns.flatMap((c: any) => [c.id, ...c.elements.map((e: any) => e.id)])])
check(demo.templates.every((t) => new Set(allIds(t)).size === allIds(t).length), 'presets: ids únicos')
check(fitSpans([8, 4]).join() === '8,4' && fitSpans([1, 1, 1]).join() === '4,4,4' && fitSpans([10, 10]).join() === '6,6' && fitSpans([7, 7, 7]).reduce((a, b) => a + b) === 12, 'fitSpans: suma 12 y proporciones')
const lat = demo.templates.find((t) => t.id === 'nt-lateral')!
const body = allElements(lat).find((e) => e.type === 'cuerpo')!
const side = lat.regions[2].grid!.cells[1]
let t = moveElement(lat, body.id, side.id, 0)
check(findElement(t, body.id)!.column.id === side.id && findElement(t, body.id)!.index === 0 && allElements(t).length === allElements(lat).length, 'mover a otra columna, sin perder elementos')
const main = lat.regions[2].grid!.cells[0]
t = moveElement(lat, main.elements[0].id, main.id, 3)
check(t.regions[2].grid!.cells[0].elements.map((e) => e.type).join() === 'cuerpo,tags,imagen', 'mover dentro de la misma celda (al final)')
check(lat.regions[2].grid!.cells.map((cell) => cell.layout.desktop.w).join() === '8,4', 'las regiones con columnas previas se migran a celdas de grilla equivalentes')
t = duplicateElement(lat, body.id, 'nuevo')
const a = findElement(t, 'nuevo')!.element
check(a.type === 'cuerpo' && a !== body && findElement(t, 'nuevo')!.index === findElement(t, body.id)!.index + 1, 'duplicar elemento: copia independiente debajo')
const noticias = allElements(lat).find((e) => e.type === 'noticias')!
t = duplicateElement(lat, noticias.id, 'n2')
t = updateElement(t, 'n2', { config: { ...findElement(t, 'n2')!.element.config, title: 'Otro' } })
check(findElement(t, noticias.id)!.element.config.title !== 'Otro', 'la copia no comparte configuración mutable')
t = duplicateRegion(lat, lat.regions[2].id, mk)
check(t.regions.length === lat.regions.length + 1 && new Set(allIds(t)).size === allIds(t).length, 'duplicar región: ids nuevos')
const c = cloneTemplate(lat, 'nt-copia', 'Copia', NOW, mk)
check(c.id === 'nt-copia' && allIds(c).every((id: string) => !allIds(lat).includes(id)) && allElements(c).length === allElements(lat).length, 'duplicar plantilla: todo con ids nuevos')
check(allElements(removeElement(lat, body.id)).length === allElements(lat).length - 1, 'quitar elemento')
t = insertElement(lat, side.id, 99, createElement('espacio', 'esp'))
check(findElement(t, 'esp')!.index === side.elements.length, 'insertar con índice fuera de rango va al final')
const weird = normalizeTemplate({ id: 'w', regions: [{ id: 'r', columns: [{ id: 'c', span: 20, elements: [{ id: 'e', type: 'titulo', style: { fontSize: 999, text: 'rojo', bg: '#ABCDEF', borderWidth: 3 } }, { id: 'e', type: 'cuerpo' }, { type: 'video' }] }, { id: 'c', span: 20 }] }], styles: { titleSize: 5, pageBg: 'javascript:alert(1)', headingFont: 'Comic' } }, NOW)!
const els = weird.regions[0].grid!.cells.flatMap((x) => x.elements)
check(weird.regions[0].grid!.cells.map((x) => x.layout.desktop.w).join() === '6,6' && new Set(allIds(weird)).size === allIds(weird).length, 'normaliza anchos y migra la región a grilla')
check(els.length === 2 && els[0].style.fontSize === 96 && els[0].style.text === undefined && els[0].style.bg === '#abcdef', 'normaliza estilos: rangos, colores inválidos fuera, tipos desconocidos fuera')
check(weird.styles.titleSize === 16 && weird.styles.pageBg === undefined && weird.styles.headingFont === undefined, 'normaliza estilos de página')
const espacio = normalizeTemplate({ id: 'z', regions: [{ columns: [{ elements: [{ type: 'imagen', style: { fontSize: 20 } }] }] }] }, NOW)!
check(espacio.regions[0].grid!.cells[0].elements[0].style.fontSize === undefined, 'un estilo que el tipo no admite no se guarda')
check(normalizeTemplatesData({ templates: [{ id: 'a', active: false }, { id: 'a' }], defaultId: 'zz' }, NOW)!.templates.filter((t) => t.pageType === 'articulo').length === 1 && normalizeTemplatesData({ templates: [{ id: 'a', active: false }], defaultId: 'a' }, NOW)!.templates[0].active, 'datos: sin duplicados; la predeterminada queda activa')
check(normalizeTemplatesData({ templates: [] }, NOW) === null && normalizeTemplatesData('x', NOW) === null, 'datos inválidos: null (se usan los de ejemplo)')
check(scaleFont(40, 'mobile') === 32 && scaleFont(40, 'tablet') === 36 && scaleFont(18, 'mobile') === 18 && scaleFont(22, 'mobile') === 20, 'escala de letra en tablet y móvil')
check(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 1, e: 2 }] } }) === canonicalJson({ a: { c: [3, { e: 2, f: 1 }], d: 2 }, b: 1 }) && canonicalJson([1, 2]) !== canonicalJson([2, 1]), 'canonicalJson: ignora el orden de claves, no el de listas')
const t0 = demo.templates[1]
const reordered = { ...t0, styles: Object.fromEntries(Object.entries({ ...t0.styles, titleSize: 50, headingFont: 'georgia' }).reverse()) }
check(canonicalJson(normalizeTemplate(reordered, NOW)) === canonicalJson(reordered) && JSON.stringify(normalizeTemplate(normalizeTemplate(reordered, NOW), NOW)) === JSON.stringify(normalizeTemplate(reordered, NOW)), 'normalizar al guardar: mismo contenido y forma estable')
