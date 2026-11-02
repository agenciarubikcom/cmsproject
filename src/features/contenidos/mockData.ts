// DATOS DE DEMOSTRACIÓN. Todas las notas, lugares y personas son ficticios.
import { placeholderImage } from '../../lib/placeholder'
import { noteSlug, paragraphsDoc } from './selectors'
import { demoCategoryId, demoTagId } from '../taxonomy/demo'
import { toStoredNote } from './taxonomyLinks'
import { demoAuthorId } from '../usuarios/demo'
import type { ContenidosData, Note, NoteStatus, RichTextDoc } from './types'

/** v2 (ADR 0012): categoría y tags por id (`categoryId`, `tagIds`). v3 (ADR 0017): autor por id (`authorId`). */
export const CONTENIDOS_SCHEMA_VERSION = 3

interface RawNote {
  title: string
  copete: string
  author: string
  date: string
  section: string
  status: NoteStatus
  volanta?: string
  tags: string[]
}

/** Notas originales del prototipo (nota-001 a nota-018: las usan las páginas de Portada). */
const RAW: RawNote[] = [
  { title: 'Valdemora inaugura un parque de lectura al aire libre junto al río', copete: 'El espacio ficticio contará con bibliotecas abiertas, bancos con sombra y talleres los fines de semana.', author: 'Lucía Ferraro (demo)', date: '2026-10-11T09:40:00-03:00', section: 'Ciudad', status: 'publicada', volanta: 'Espacios públicos', tags: ['Valdemora', 'Parques', 'Lectura'] },
  { title: 'La cooperativa Puerto Lumen proyecta duplicar su producción de miel', copete: 'Los socios de esta cooperativa imaginaria planean sumar 400 colmenas en los próximos dos años.', author: 'Martín Ocampo (demo)', date: '2026-10-11T08:15:00-03:00', section: 'Economía', status: 'publicada', volanta: 'Producción', tags: ['Cooperativas', 'Agro'] },
  { title: 'Un equipo de estudiantes construye un telescopio con piezas recicladas', copete: 'El proyecto escolar de la ciudad ficticia de Arenales ya captó imágenes de los anillos de Saturno.', author: 'Inés Barrios (demo)', date: '2026-10-10T19:05:00-03:00', section: 'Ciencia', status: 'publicada', tags: ['Arenales', 'Astronomía', 'Educación'] },
  { title: 'El festival de cine de Costa Bruma anuncia su programación completa', copete: 'Treinta películas inventadas para esta demostración competirán durante una semana de proyecciones.', author: 'Tomás Rivero (demo)', date: '2026-10-10T17:30:00-03:00', section: 'Cultura', status: 'publicada', volanta: 'Cine', tags: ['Costa Bruma', 'Cine', 'Festivales'] },
  { title: 'Atlético Valdemora gana el clásico y se acerca a la punta', copete: 'Con un gol en el último minuto, el equipo ficticio quedó a dos puntos del líder del torneo.', author: 'Diego Saravia (demo)', date: '2026-10-10T22:10:00-03:00', section: 'Deportes', status: 'publicada', tags: ['Valdemora', 'Fútbol'] },
  { title: 'Nueva línea de tranvía conectará el centro con el barrio Las Acacias', copete: 'La obra imaginaria demandará 18 meses y sumará siete paradas a la red de transporte.', author: 'Lucía Ferraro (demo)', date: '2026-10-09T11:20:00-03:00', section: 'Ciudad', status: 'publicada', volanta: 'Transporte', tags: ['Valdemora', 'Transporte'] },
  { title: 'El mercado de frutas de Arenales prueba un sistema de pago sin efectivo', copete: 'La experiencia piloto, creada para esta demo, se extenderá a otros mercados si funciona.', author: 'Martín Ocampo (demo)', date: '2026-10-09T10:00:00-03:00', section: 'Economía', status: 'revision', tags: ['Arenales', 'Pagos digitales'] },
  { title: 'Investigadores ficticios descubren una nueva especie de rana en la sierra', copete: 'El anfibio, de color verde lima, fue registrado durante una expedición de tres semanas.', author: 'Inés Barrios (demo)', date: '2026-10-08T16:45:00-03:00', section: 'Ciencia', status: 'publicada', tags: ['Biodiversidad'] },
  { title: 'La orquesta juvenil de Costa Bruma prepara una gira por cinco ciudades', copete: 'Sesenta músicos de esta agrupación inventada llevarán un repertorio de compositores locales.', author: 'Tomás Rivero (demo)', date: '2026-10-08T09:30:00-03:00', section: 'Cultura', status: 'publicada', tags: ['Costa Bruma', 'Música'] },
  { title: 'Maratón de Valdemora: récord de inscriptos para la edición de primavera', copete: 'Más de 6.000 corredores ficticios participarán del recorrido de 42 kilómetros.', author: 'Diego Saravia (demo)', date: '2026-10-07T18:00:00-03:00', section: 'Deportes', status: 'publicada', volanta: 'Atletismo', tags: ['Valdemora', 'Atletismo'] },
  { title: 'Abre el primer centro de reparación comunitaria de electrodomésticos', copete: 'Vecinos voluntarios enseñarán a reparar tostadoras, lámparas y radios en este espacio imaginario.', author: 'Lucía Ferraro (demo)', date: '2026-10-07T12:10:00-03:00', section: 'Ciudad', status: 'borrador', tags: ['Reciclaje'] },
  { title: 'Una biblioteca digital reúne 2.000 libros de autores de la región', copete: 'La plataforma, creada para esta demostración, permitirá préstamos gratuitos desde el celular.', author: 'Tomás Rivero (demo)', date: '2026-10-06T15:25:00-03:00', section: 'Cultura', status: 'publicada', tags: ['Libros', 'Lectura'] },
  { title: 'Las ferias de barrio de Valdemora sumarán puestos de productores locales', copete: 'La medida, imaginada para esta demo, busca acercar frutas y verduras de estación a precios accesibles.', author: 'Martín Ocampo (demo)', date: '2026-10-11T07:30:00-03:00', section: 'Economía', status: 'publicada', tags: ['Valdemora', 'Ferias'] },
  { title: 'Un taller textil de Arenales exporta su primera colección de lana teñida a mano', copete: 'Las doce artesanas del taller ficticio celebran un pedido de 300 prendas.', author: 'Martín Ocampo (demo)', date: '2026-10-06T10:40:00-03:00', section: 'Economía', status: 'publicada', tags: ['Arenales', 'Exportaciones'] },
  { title: 'Un satélite escolar transmitirá datos del clima de la región', copete: 'El aparato, del tamaño de una taza y creado para esta demostración, se lanzará en primavera.', author: 'Inés Barrios (demo)', date: '2026-10-05T13:15:00-03:00', section: 'Ciencia', status: 'publicada', tags: ['Educación', 'Clima'] },
  { title: 'La selección juvenil de básquet de Costa Bruma clasifica al torneo nacional', copete: 'El equipo imaginario ganó sus cinco partidos de la fase de grupos.', author: 'Diego Saravia (demo)', date: '2026-10-09T20:45:00-03:00', section: 'Deportes', status: 'publicada', tags: ['Costa Bruma', 'Básquet'] },
  { title: 'Natación en aguas abiertas: cruzaron el lago de Valdemora 200 nadadores', copete: 'La prueba ficticia de 3 kilómetros se corrió con agua a 18 grados.', author: 'Diego Saravia (demo)', date: '2026-10-05T11:00:00-03:00', section: 'Deportes', status: 'publicada', tags: ['Valdemora', 'Natación'] },
  { title: 'Valdemora suma 40 nuevos contenedores para reciclaje de vidrio', copete: 'Los puntos de recolección imaginarios se ubicarán cerca de escuelas y plazas.', author: 'Lucía Ferraro (demo)', date: '2026-10-04T09:05:00-03:00', section: 'Ciudad', status: 'publicada', tags: ['Valdemora', 'Reciclaje'] },
  // Notas agregadas con el módulo Contenidos (estados variados y paginación).
  { title: 'El puerto de Valdemora recibirá cruceros desde la próxima temporada', copete: 'La terminal ficticia sumará un muelle de 300 metros y un centro de información turística.', author: 'Martín Ocampo (demo)', date: '2026-12-15T08:00:00-03:00', section: 'Economía', status: 'programada', volanta: 'Turismo', tags: ['Valdemora', 'Turismo'] },
  { title: 'Arenales celebra cien años de su teatro municipal con funciones gratuitas', copete: 'El edificio imaginario abrirá sus puertas durante un mes con obras de elencos locales.', author: 'Tomás Rivero (demo)', date: '2026-11-20T20:00:00-03:00', section: 'Cultura', status: 'programada', tags: ['Arenales', 'Teatro'] },
  { title: 'Un estudio ficticio mide cuánta agua ahorran los techos verdes', copete: 'Investigadores de una universidad inventada compararon 40 edificios durante un año.', author: 'Inés Barrios (demo)', date: '2026-10-03T10:30:00-03:00', section: 'Ciencia', status: 'revision', tags: ['Clima', 'Arquitectura'] },
  { title: 'Ciclovía costera: el tramo norte estará listo antes del verano', copete: 'Los cuatro kilómetros de esta obra imaginaria unirán la rambla con el parque de las Dunas.', author: 'Lucía Ferraro (demo)', date: '2026-10-02T09:00:00-03:00', section: 'Ciudad', status: 'publicada', tags: ['Valdemora', 'Transporte', 'Bicicletas'] },
  { title: 'Torneo de ajedrez escolar reúne a 500 participantes en Costa Bruma', copete: 'Durante dos días, chicos y chicas de 40 escuelas ficticias jugaron partidas simultáneas.', author: 'Diego Saravia (demo)', date: '2026-10-01T16:20:00-03:00', section: 'Deportes', status: 'publicada', tags: ['Costa Bruma', 'Ajedrez', 'Educación'] },
  { title: 'Guía para entender las nuevas tarifas del transporte metropolitano', copete: 'Explicamos, con valores inventados para esta demo, cuánto cuesta cada tramo.', author: 'Martín Ocampo (demo)', date: '2026-10-12T07:00:00-03:00', section: 'Economía', status: 'borrador', tags: ['Transporte'] },
  { title: 'La feria del libro de Valdemora tendrá un pabellón dedicado a la historieta', copete: 'Ilustradores ficticios darán talleres y firmarán ejemplares durante los diez días de feria.', author: 'Tomás Rivero (demo)', date: '2026-09-30T12:00:00-03:00', section: 'Cultura', status: 'publicada', tags: ['Valdemora', 'Libros', 'Historieta'] },
  { title: 'Detectan una lluvia de meteoros visible desde la costa este fin de semana', copete: 'Astrónomos aficionados de esta demo recomiendan mirar hacia el noreste después de medianoche.', author: 'Inés Barrios (demo)', date: '2026-09-29T18:40:00-03:00', section: 'Ciencia', status: 'publicada', tags: ['Astronomía'] },
]

const FILLER: Record<string, string[]> = {
  Ciudad: [
    'Según explicaron fuentes de la intendencia ficticia, el proyecto se discutió durante meses con las comisiones vecinales, que pidieron priorizar la accesibilidad y la iluminación.',
    'Los vecinos consultados para esta demostración valoraron la iniciativa, aunque reclamaron que las obras no afecten la circulación en las calles cercanas durante los fines de semana.',
    'El cronograma previsto incluye una etapa de prueba de tres meses, después de la cual se evaluarán ajustes antes de extender la experiencia a otros barrios de la ciudad.',
  ],
  Economía: [
    'Los números presentados, inventados para esta demostración, muestran un crecimiento sostenido en los últimos tres trimestres, impulsado por la demanda interna y por nuevos compradores.',
    'Desde la cámara empresarial ficticia de la región señalaron que el desafío ahora es sostener el ritmo sin que suban los costos de producción ni los precios finales.',
    'Los especialistas consultados coincidieron en que la experiencia puede servir de modelo para otros emprendimientos pequeños que buscan escalar sin perder su identidad.',
  ],
  Ciencia: [
    'El equipo de investigación, que trabaja en un laboratorio imaginario, documentó cada etapa del proceso para que otros grupos puedan repetir el experimento y verificar los resultados.',
    'Los datos se compartirán en un repositorio abierto, una práctica cada vez más extendida que permite que estudiantes y aficionados participen en el análisis.',
    'Los autores advierten que se trata de un primer paso y que harán falta nuevas mediciones durante el próximo año para confirmar las conclusiones.',
  ],
  Cultura: [
    'La propuesta, imaginada para esta demostración, combina artistas consagrados con jóvenes que se presentan por primera vez ante el público de la región.',
    'Las entradas serán gratuitas o a precios populares, y habrá funciones con interpretación en lengua de señas y audiodescripción para personas con discapacidad visual.',
    'Los organizadores esperan superar la convocatoria del año pasado y ya trabajan en una edición itinerante que recorrerá los pueblos del interior.',
  ],
  Deportes: [
    'El cuerpo técnico ficticio destacó el compromiso del plantel durante la preparación y adelantó que no habrá cambios importantes para el próximo compromiso.',
    'La hinchada acompañó durante toda la jornada, en un ambiente festivo que los organizadores de esta demostración calificaron como ejemplar.',
    'Con este resultado, el equipo llega a la recta final de la temporada con chances concretas de pelear por el título y por un lugar en las copas internacionales.',
  ],
}

function demoBody(raw: RawNote, i: number): RichTextDoc {
  const filler = FILLER[raw.section] ?? FILLER.Ciudad
  const doc = paragraphsDoc([raw.copete, ...filler])
  // Algunas notas muestran más formatos del editor (subtítulo, lista y cita).
  if (i % 4 === 0) {
    doc.content = [
      ...(doc.content ?? []).slice(0, 2),
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Los datos clave' }] },
      {
        type: 'bulletList',
        content: ['Proyecto ficticio creado para la demostración.', 'Sin relación con personas o lugares reales.', 'Cifras inventadas.'].map((text) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
        })),
      },
      {
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: '“Es una buena noticia para toda la comunidad”, ', marks: [{ type: 'italic' }] }, { type: 'text', text: 'dijo una vocera ficticia.' }] }],
      },
      ...(doc.content ?? []).slice(2),
    ]
  }
  return doc
}

export const DEMO_NOTES: Note[] = RAW.map((raw, i) => {
  const id = `nota-${String(i + 1).padStart(3, '0')}`
  const created = new Date(Date.parse(raw.date) - 3 * 3_600_000).toISOString()
  const updated = raw.status === 'programada' ? '2026-10-10T12:00:00-03:00' : raw.date
  return {
    id,
    contentType: 'articulo',
    volanta: raw.volanta ?? '',
    title: raw.title,
    copete: raw.copete,
    body: demoBody(raw, i),
    authorId: demoAuthorId(raw.author),
    author: raw.author,
    categoryId: demoCategoryId(raw.section),
    tagIds: raw.tags.map(demoTagId),
    section: raw.section,
    tags: raw.tags,
    image: placeholderImage(raw.section, i + 1),
    imageAlt: `Ilustración de demostración de la sección ${raw.section}`,
    imageCredit: 'Imagen generada (demo)',
    date: new Date(raw.date).toISOString(),
    slug: noteSlug(raw.title),
    seo: { title: '', description: '' },
    status: raw.status,
    createdAt: created,
    updatedAt: new Date(updated).toISOString(),
    demo: true,
  }
})

export function createDemoContenidos(): ContenidosData {
  return { schemaVersion: CONTENIDOS_SCHEMA_VERSION, notes: structuredClone(DEMO_NOTES).map(toStoredNote) }
}
