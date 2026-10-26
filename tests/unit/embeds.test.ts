// Marcas de bloques insertados en el cuerpo (ADR 0009).
import { check } from './check'
import { anchorIds, normalizeEmbeds, removeAnchors } from '../../src/features/contenidos/embeds'
const doc = { type: 'doc', content: [{ type: 'paragraph' }, { type: 'noteEmbed', attrs: { id: 'a' } }, { type: 'blockquote', content: [{ type: 'noteEmbed', attrs: { id: 'b' } }, { type: 'paragraph' }] }, { type: 'noteEmbed', attrs: { id: 'a' } }] } as never
check(anchorIds(doc).join() === 'a,b,a', 'anchorIds: en orden, también anidadas y repetidas')
check(anchorIds(removeAnchors(doc, 'a')).join() === 'b' && anchorIds(removeAnchors(doc, 'b')).join() === 'a,a', 'removeAnchors quita solo las del bloque')
check(JSON.stringify(removeAnchors({ type: 'doc', content: [{ type: 'noteEmbed', attrs: { id: 'a' } }] } as never, 'a').content) === '[{"type":"paragraph"}]', 'documento vacío queda con un párrafo')
const n = normalizeEmbeds([{ id: 'x', type: 'autor', placement: 'texto' }, { id: 'y', type: 'autor', placement: 'raro' }, { id: 'z', type: 'autor' }])
check(n.map((e) => e.placement).join() === 'texto,parrafo,parrafo', 'placement: texto se conserva; viejo o inválido = parrafo')
