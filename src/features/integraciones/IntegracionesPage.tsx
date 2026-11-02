import { FileUp, Globe2, Image as ImageIcon, Shapes, Tags as TagsIcon, UserRound } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { useConfirm } from '../../components/ui/confirmContext'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { uniqueSlug } from '../../lib/slug'
import { LIMITS } from '../contenidos/catalog'
import { noteSlug } from '../contenidos/selectors'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import type { Note } from '../contenidos/types'
import { cleanName, toSlug } from '../taxonomy/model'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import type { Category, Tag } from '../taxonomy/types'
import { useAccess, useUsuarios } from '../usuarios/usuariosStoreContext'
import { htmlToPlainText, htmlToRichText, parseWordPressXml, sanitizeWordPressSlug, wordPressStatusToNoteStatus, type WordPressCategory, type WordPressImportData, type WordPressPost, type WordPressTag } from './wordpress'

interface ImportResult {
  notes: number
  categories: number
  tags: number
}

function summarizeText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max).trim()}…`
}

function statCard(label: string, value: number, icon: typeof Globe2) {
  const Icon = icon
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-ink-secondary">
        <Icon className="size-4" aria-hidden />
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
    </div>
  )
}

export function IntegracionesPage() {
  const toast = useToast()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const access = useAccess()
  const { users } = useUsuarios()
  const { notes, saveNote } = useContenidos()
  const { categories, tags, saveCategory, saveTag } = useTaxonomy()
  const [busy, setBusy] = useState(false)
  const [fileName, setFileName] = useState('')
  const [source, setSource] = useState<WordPressImportData | null>(null)
  const [createTaxonomy, setCreateTaxonomy] = useState(access.can('taxonomia.gestionar'))
  const [result, setResult] = useState<ImportResult | null>(null)
  const canCreateNotes = access.can('contenidos.crear') || access.can('contenidos.editar')
  const canManageTaxonomy = access.can('taxonomia.gestionar')

  const preview = useMemo(() => {
    if (!source) return null
    const categoryBySlug = new Set(categories.map((category) => category.slug))
    const tagBySlug = new Set(tags.map((tag) => tag.slug))
    const missingCategories = source.categories.filter((category) => !categoryBySlug.has(category.slug))
    const missingTags = source.tags.filter((tag) => !tagBySlug.has(tag.slug))
    const withImage = source.posts.filter((post) => Boolean(post.featuredImage)).length
    const published = source.posts.filter((post) => wordPressStatusToNoteStatus(post.status, post.date) === 'publicada').length
    const scheduled = source.posts.filter((post) => wordPressStatusToNoteStatus(post.status, post.date) === 'programada').length
    const review = source.posts.filter((post) => wordPressStatusToNoteStatus(post.status, post.date) === 'revision').length
    return { missingCategories, missingTags, withImage, published, scheduled, review }
  }, [source, categories, tags])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const parsed = parseWordPressXml(await file.text())
      setFileName(file.name)
      setSource(parsed)
      setResult(null)
      toast.success(`Se leyó ${file.name}: ${parsed.posts.length} ${parsed.posts.length === 1 ? 'nota' : 'notas'} listas para revisar.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setFileName('')
      setSource(null)
      setResult(null)
      toast.error(`No se pudo leer el XML de WordPress: ${message}`)
    }
  }

  const importNow = async () => {
    if (!source) return
    const ok = await confirm({
      title: 'Importar notas desde WordPress',
      message: `Se van a crear ${source.posts.length} ${source.posts.length === 1 ? 'nota' : 'notas'} en Contenidos${createTaxonomy ? ' y también las categorías/tags que falten' : ''}.`,
      confirmLabel: 'Importar',
      tone: 'primary',
    })
    if (!ok) return

    setBusy(true)
    try {
      let categoryList = [...categories]
      let tagList = [...tags]
      const categoryMap = new Map<string, Category>()
      const tagMap = new Map<string, Tag>()
      const categoryNameMap = new Map(categoryList.map((category) => [cleanName(category.name).toLocaleLowerCase('es'), category]))
      const tagNameMap = new Map(tagList.map((tag) => [cleanName(tag.name).toLocaleLowerCase('es'), tag]))

      for (const category of categoryList) categoryMap.set(category.slug, category)
      for (const tag of tagList) tagMap.set(tag.slug, tag)

      let createdCategories = 0
      let createdTags = 0

      const ensureCategory = async (item: WordPressCategory): Promise<Category | null> => {
        const bySlug = categoryMap.get(item.slug)
        if (bySlug) return bySlug
        const byName = categoryNameMap.get(cleanName(item.name).toLocaleLowerCase('es'))
        if (byName) {
          categoryMap.set(item.slug, byName)
          return byName
        }
        if (!createTaxonomy || !canManageTaxonomy) return null
        const parent = item.parentSlug ? categoryMap.get(item.parentSlug) ?? null : null
        const now = new Date().toISOString()
        const category: Category = {
          id: uid('cat'),
          name: item.name,
          slug: item.slug || toSlug(item.name) || `categoria-${createdCategories + 1}`,
          description: summarizeText(item.description, 300),
          image: '',
          imageAlt: '',
          parentId: parent?.id ?? null,
          active: true,
          sortOrder: categoryList.filter((category) => category.parentId === (parent?.id ?? null)).length,
          seoTitle: '',
          seoDescription: '',
          createdAt: now,
          updatedAt: now,
        }
        const saved = await saveCategory(category)
        if (!saved.ok) throw new Error(saved.errors.name || saved.errors.slug || 'No se pudo crear una categoría.')
        createdCategories++
        categoryList = [...categoryList, category]
        categoryMap.set(item.slug, category)
        categoryNameMap.set(cleanName(item.name).toLocaleLowerCase('es'), category)
        return category
      }

      const pendingCategories = [...source.categories]
      let guard = 0
      while (pendingCategories.length && guard < source.categories.length + 1) {
        guard++
        let progress = false
        for (let i = pendingCategories.length - 1; i >= 0; i--) {
          const item = pendingCategories[i]
          if (item.parentSlug && !categoryMap.has(item.parentSlug) && source.categories.some((category) => category.slug === item.parentSlug)) continue
          await ensureCategory(item)
          pendingCategories.splice(i, 1)
          progress = true
        }
        if (!progress) break
      }

      const ensureTag = async (item: WordPressTag): Promise<Tag | null> => {
        const bySlug = tagMap.get(item.slug)
        if (bySlug) return bySlug
        const byName = tagNameMap.get(cleanName(item.name).toLocaleLowerCase('es'))
        if (byName) {
          tagMap.set(item.slug, byName)
          return byName
        }
        if (!createTaxonomy || !canManageTaxonomy) return null
        const now = new Date().toISOString()
        const tag: Tag = {
          id: uid('tag'),
          name: item.name,
          slug: item.slug || toSlug(item.name) || `tag-${createdTags + 1}`,
          description: '',
          image: '',
          imageAlt: '',
          active: true,
          createdAt: now,
          updatedAt: now,
        }
        const saved = await saveTag(tag)
        if (!saved.ok) throw new Error(saved.errors.name || saved.errors.slug || 'No se pudo crear un tag.')
        createdTags++
        tagList = [...tagList, tag]
        tagMap.set(item.slug, tag)
        tagNameMap.set(cleanName(item.name).toLocaleLowerCase('es'), tag)
        return tag
      }

      for (const item of source.tags) await ensureTag(item)

      const usedSlugs = new Set(notes.map((note) => note.slug))
      const byEmail = new Map(users.filter((user) => user.email).map((user) => [user.email.toLocaleLowerCase('es'), user]))
      const byName = new Map(users.map((user) => [user.name.toLocaleLowerCase('es'), user]))
      const authorsByLogin = new Map(source.authors.map((author) => [author.login, author]))

      const authorFor = (login: string) => {
        const author = authorsByLogin.get(login)
        if (!author) return access.user
        return byEmail.get(author.email.toLocaleLowerCase('es')) ?? byName.get(author.displayName.toLocaleLowerCase('es')) ?? byName.get(author.login.toLocaleLowerCase('es')) ?? access.user
      }

      const makeCopete = (post: WordPressPost, bodyText: string) => summarizeText(htmlToPlainText(post.excerptHtml) || bodyText, LIMITS.copete.max)

      let imported = 0
      for (const post of source.posts) {
        const title = summarizeText(post.title || `Importada ${post.id}`, LIMITS.title.max)
        const baseSlug = sanitizeWordPressSlug(post.slug, noteSlug(title)) || noteSlug(title) || `nota-${post.id}`
        const slug = uniqueSlug(Array.from(usedSlugs), baseSlug)
        usedSlugs.add(slug)
        const category = post.categorySlugs.map((slug) => categoryMap.get(slug)).find(Boolean) ?? null
        const tagRefs = post.tagSlugs.map((slug) => tagMap.get(slug)).filter((tag): tag is Tag => Boolean(tag)).slice(0, LIMITS.tags.max)
        const author = authorFor(post.authorLogin)
        const body = htmlToRichText(post.contentHtml)
        const bodyText = htmlToPlainText(post.contentHtml)
        const note: Note = {
          id: uid('nota'),
          contentType: 'articulo',
          volanta: '',
          title,
          copete: makeCopete(post, bodyText),
          body,
          authorId: author.id,
          author: author.name,
          categoryId: category?.id ?? '',
          tagIds: tagRefs.map((tag) => tag.id),
          section: category?.name ?? '',
          tags: tagRefs.map((tag) => tag.name),
          image: post.featuredImage ?? '',
          imageAlt: '',
          imageCredit: '',
          date: post.date,
          slug,
          seo: { title: '', description: summarizeText(htmlToPlainText(post.excerptHtml) || bodyText, LIMITS.seoDescription.max) },
          status: wordPressStatusToNoteStatus(post.status, post.date),
          createdAt: post.date,
          updatedAt: post.updatedAt,
        }
        if (!(await saveNote(note))) throw new Error(`No se pudo guardar la nota “${title}”.`)
        imported++
      }

      setResult({ notes: imported, categories: createdCategories, tags: createdTags })
      toast.success(`Importación lista: ${imported} ${imported === 1 ? 'nota creada' : 'notas creadas'}.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(`No se pudo completar la importación: ${message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Integraciones"
        description="Importá notas desde un XML de WordPress (WXR). Se crean noticias del CMS, con fecha, estado, slug, cuerpo, imagen destacada, categoría y tags cuando estén disponibles."
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".xml,text/xml,application/xml"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void onFile(file)
              }}
            />
            <Button onClick={() => fileRef.current?.click()} data-testid="wordpress-import-file">
              <FileUp className="size-4" aria-hidden /> Elegir XML…
            </Button>
            <Button variant="primary" onClick={() => void importNow()} disabled={!source || busy || !canCreateNotes} data-testid="wordpress-import-run">
              {busy ? 'Importando…' : 'Importar notas'}
            </Button>
          </>
        }
      />

      <div className="max-w-[1100px] space-y-5 p-5 sm:p-6">
        {!canCreateNotes && <Notice tone="warning">Tu perfil no puede crear o editar noticias, así que el importador está en solo lectura.</Notice>}
        {!canManageTaxonomy && <Notice tone="info">Tu perfil no puede crear categorías ni tags. El importador va a usar solo los que ya existan en el CMS; lo que falte se omite.</Notice>}

        <section className="rounded-lg border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Archivo</h2>
          <p className="mt-1 text-sm text-ink-secondary">{fileName ? `Cargado: ${fileName}` : 'Elegí un export XML de WordPress (WXR). También sirve para probar con `thebreakingnews-demo.xml`.'}</p>
          <div className="mt-3 space-y-2">
            <Checkbox label="Crear categorías y tags faltantes" checked={createTaxonomy} disabled={!canManageTaxonomy || busy} onChange={(e) => setCreateTaxonomy(e.target.checked)} />
          </div>
        </section>

        {source && preview && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6" data-testid="wordpress-import-summary">
              {statCard('Notas', source.posts.length, Globe2)}
              {statCard('Autores', source.authors.length, UserRound)}
              {statCard('Categorías', source.categories.length, Shapes)}
              {statCard('Tags', source.tags.length, TagsIcon)}
              {statCard('Con imagen', preview.withImage, ImageIcon)}
              {statCard('Publicadas', preview.published, Globe2)}
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold text-ink">Origen detectado</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div>
                    <dt className="text-ink-secondary">Sitio</dt>
                    <dd className="font-medium text-ink">{source.siteTitle || 'Sin título'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-secondary">URL</dt>
                    <dd className="break-all font-medium text-ink">{source.siteUrl || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-secondary">Estados</dt>
                    <dd className="font-medium text-ink">
                      {preview.published} publicadas, {preview.scheduled} programadas, {preview.review} en revisión y {source.posts.length - preview.published - preview.scheduled - preview.review} borradores.
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-lg border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold text-ink">Lo que falta en el CMS</h2>
                <ul className="mt-3 space-y-2 text-sm text-ink-2">
                  <li>{preview.missingCategories.length} categorías nuevas</li>
                  <li>{preview.missingTags.length} tags nuevos</li>
                  <li>Los autores sin coincidencia se asignan al usuario actual ({access.user.name}).</li>
                </ul>
                {(!createTaxonomy || !canManageTaxonomy) && (preview.missingCategories.length > 0 || preview.missingTags.length > 0) && (
                  <Notice tone="warning" className="mt-3">
                    Hay taxonomías faltantes y no se van a crear: las notas entran igual, pero esas relaciones se omiten.
                  </Notice>
                )}
              </div>
            </section>

            <section className="rounded-lg border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold text-ink">Primeras notas a importar</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-line text-xs text-ink-secondary">
                    <tr>
                      <th className="px-2 py-2 font-semibold">Título</th>
                      <th className="px-2 py-2 font-semibold">Slug</th>
                      <th className="px-2 py-2 font-semibold">Autor</th>
                      <th className="px-2 py-2 font-semibold">Categoría</th>
                      <th className="px-2 py-2 font-semibold">Tags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {source.posts.slice(0, 10).map((post) => {
                      const author = source.authors.find((item) => item.login === post.authorLogin)
                      return (
                        <tr key={post.id} className="border-b border-line-soft last:border-0">
                          <td className="px-2 py-2 font-medium text-ink">{post.title || `Sin título (${post.id})`}</td>
                          <td className="px-2 py-2 text-ink-secondary">{post.slug || '—'}</td>
                          <td className="px-2 py-2 text-ink-secondary">{author?.displayName || post.authorLogin || access.user.name}</td>
                          <td className="px-2 py-2 text-ink-secondary">{post.categorySlugs[0] || '—'}</td>
                          <td className="px-2 py-2 text-ink-secondary">{post.tagSlugs.slice(0, 3).join(', ') || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {result && (
          <Notice tone="info" data-testid="wordpress-import-result">
            Importación terminada: {result.notes} {result.notes === 1 ? 'nota' : 'notas'}, {result.categories} {result.categories === 1 ? 'categoría nueva' : 'categorías nuevas'} y {result.tags} {result.tags === 1 ? 'tag nuevo' : 'tags nuevos'}.
          </Notice>
        )}
      </div>
    </div>
  )
}
