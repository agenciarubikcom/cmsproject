import { plainText } from '../contenidos/selectors'
import type { NoteStatus, RichTextDoc, RichTextMark, RichTextNode } from '../contenidos/types'

export interface WordPressAuthor {
  login: string
  displayName: string
  email: string
}

export interface WordPressCategory {
  slug: string
  name: string
  description: string
  parentSlug: string
}

export interface WordPressTag {
  slug: string
  name: string
}

export interface WordPressPost {
  id: string
  title: string
  slug: string
  status: string
  date: string
  updatedAt: string
  excerptHtml: string
  contentHtml: string
  authorLogin: string
  categorySlugs: string[]
  tagSlugs: string[]
  featuredImage?: string
}

export interface WordPressImportData {
  siteTitle: string
  siteUrl: string
  authors: WordPressAuthor[]
  categories: WordPressCategory[]
  tags: WordPressTag[]
  posts: WordPressPost[]
}

const NOTE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'HR', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'ASIDE', 'FIGURE'])

function directChildren(parent: Element, tag: string): Element[] {
  return Array.from(parent.children).filter((child) => child.tagName === tag)
}

function childText(parent: Element, tag: string): string {
  return directChildren(parent, tag)[0]?.textContent?.trim() ?? ''
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function parseXml(xml: string): XMLDocument {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  const error = doc.getElementsByTagName('parsererror')[0]
  if (error) throw new Error('El XML no es válido o está incompleto.')
  return doc
}

function parseIso(localDate: string, gmtDate: string): string {
  const gmt = gmtDate.trim()
  if (gmt) {
    const value = new Date(`${gmt.replace(' ', 'T')}Z`)
    if (!Number.isNaN(value.getTime())) return value.toISOString()
  }
  const local = localDate.trim()
  if (local) {
    const value = new Date(local.replace(' ', 'T'))
    if (!Number.isNaN(value.getTime())) return value.toISOString()
  }
  return new Date().toISOString()
}

function thumbnailId(item: Element): string {
  for (const meta of directChildren(item, 'wp:postmeta')) {
    if (childText(meta, 'wp:meta_key') === '_thumbnail_id') return childText(meta, 'wp:meta_value')
  }
  return ''
}

function termSlugs(item: Element, domain: 'category' | 'post_tag'): string[] {
  return directChildren(item, 'category')
    .filter((term) => term.getAttribute('domain') === domain)
    .map((term) => normalizeText(term.getAttribute('nicename') || term.textContent || ''))
    .filter(Boolean)
}

function headingLevel(tag: string): number {
  if (tag === 'H3') return 3
  if (tag === 'H4' || tag === 'H5' || tag === 'H6') return 4
  return 2
}

function pushMark(marks: RichTextMark[], mark: RichTextMark): RichTextMark[] {
  return [...marks, mark]
}

function inlineNodes(node: ChildNode, marks: RichTextMark[] = []): RichTextNode[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent?.replace(/\s+/g, ' ') ?? ''
    return text.trim() ? [{ type: 'text', text, ...(marks.length ? { marks } : {}) }] : []
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const el = node as Element
  switch (el.tagName) {
    case 'BR':
      return [{ type: 'hardBreak' }]
    case 'STRONG':
    case 'B':
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, pushMark(marks, { type: 'bold' })))
    case 'EM':
    case 'I':
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, pushMark(marks, { type: 'italic' })))
    case 'U':
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, pushMark(marks, { type: 'underline' })))
    case 'S':
    case 'DEL':
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, pushMark(marks, { type: 'strike' })))
    case 'CODE':
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, pushMark(marks, { type: 'code' })))
    case 'A': {
      const href = el.getAttribute('href')?.trim()
      const next = href ? pushMark(marks, { type: 'link', attrs: { href } }) : marks
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, next))
    }
    default:
      return Array.from(el.childNodes).flatMap((child) => inlineNodes(child, marks))
  }
}

function paragraphFromInline(nodes: RichTextNode[]): RichTextNode[] {
  return nodes.length ? [{ type: 'paragraph', content: nodes }] : []
}

function blockNodesFromChildren(nodes: Iterable<ChildNode>): RichTextNode[] {
  const out: RichTextNode[] = []
  let inline: RichTextNode[] = []
  const flush = () => {
    out.push(...paragraphFromInline(inline))
    inline = []
  }
  for (const node of nodes) {
    if (node.nodeType === Node.COMMENT_NODE) continue
    if (node.nodeType === Node.TEXT_NODE) {
      inline.push(...inlineNodes(node))
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const el = node as Element
    if (!BLOCK_TAGS.has(el.tagName)) {
      inline.push(...inlineNodes(el))
      continue
    }
    flush()
    out.push(...blockNodesFromElement(el))
  }
  flush()
  return out
}

function blockNodesFromElement(el: Element): RichTextNode[] {
  switch (el.tagName) {
    case 'P':
      return [{ type: 'paragraph', content: inlineNodesFromChildren(el.childNodes) }]
    case 'H1':
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5':
    case 'H6':
      return [{ type: 'heading', attrs: { level: headingLevel(el.tagName) }, content: inlineNodesFromChildren(el.childNodes) }]
    case 'UL':
      return [{ type: 'bulletList', content: listItems(el) }]
    case 'OL': {
      const start = Number(el.getAttribute('start'))
      return [{ type: 'orderedList', ...(Number.isFinite(start) && start > 1 ? { attrs: { start } } : {}), content: listItems(el) }]
    }
    case 'BLOCKQUOTE':
      return [{ type: 'blockquote', content: blockNodesFromChildren(el.childNodes) }]
    case 'PRE': {
      const text = el.textContent ?? ''
      return [{ type: 'codeBlock', content: text ? [{ type: 'text', text }] : undefined }]
    }
    case 'HR':
      return [{ type: 'horizontalRule' }]
    case 'LI':
      return [{ type: 'listItem', content: blockNodesFromChildren(el.childNodes) }]
    default: {
      const blocks = blockNodesFromChildren(el.childNodes)
      return blocks.length ? blocks : paragraphFromInline(inlineNodesFromChildren(el.childNodes))
    }
  }
}

function inlineNodesFromChildren(nodes: Iterable<ChildNode>): RichTextNode[] {
  return Array.from(nodes).flatMap((node) => inlineNodes(node))
}

function listItems(list: Element): RichTextNode[] {
  const items = directChildren(list, 'LI').flatMap((item) => blockNodesFromElement(item))
  return items.length ? items : [{ type: 'listItem', content: [{ type: 'paragraph' }] }]
}

export function htmlToRichText(html: string): RichTextDoc {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const content = blockNodesFromChildren(doc.body.childNodes)
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

export function htmlToPlainText(html: string): string {
  return plainText(htmlToRichText(html))
}

export function wordPressStatusToNoteStatus(status: string, date: string, now = Date.now()): NoteStatus {
  switch (status.trim().toLowerCase()) {
    case 'publish':
      return Date.parse(date) > now ? 'programada' : 'publicada'
    case 'future':
      return 'programada'
    case 'pending':
      return 'revision'
    default:
      return 'borrador'
  }
}

export function sanitizeWordPressSlug(raw: string, fallback: string): string {
  const slug = raw.trim().toLowerCase()
  if (NOTE_SLUG.test(slug)) return slug
  const cleanFallback = fallback.trim().toLowerCase()
  return NOTE_SLUG.test(cleanFallback) ? cleanFallback : ''
}

export function parseWordPressXml(xml: string): WordPressImportData {
  const doc = parseXml(xml)
  const channel = doc.getElementsByTagName('channel')[0]
  if (!channel) throw new Error('El XML no trae un canal de WordPress reconocible.')

  const attachments = new Map<string, string>()
  const items = directChildren(channel, 'item')
  for (const item of items) {
    if (childText(item, 'wp:post_type') !== 'attachment') continue
    const postId = childText(item, 'wp:post_id')
    const url = childText(item, 'wp:attachment_url')
    if (postId && url) attachments.set(postId, url)
  }

  const authors = directChildren(channel, 'wp:author').map((author) => ({
    login: childText(author, 'wp:author_login'),
    displayName: childText(author, 'wp:author_display_name'),
    email: childText(author, 'wp:author_email'),
  }))

  const categories = directChildren(channel, 'wp:category')
    .map((category) => ({
      slug: normalizeText(childText(category, 'wp:category_nicename')),
      name: normalizeText(childText(category, 'wp:cat_name')),
      description: childText(category, 'wp:category_description'),
      parentSlug: normalizeText(childText(category, 'wp:category_parent')),
    }))
    .filter((category) => category.slug && category.name)

  const tags = directChildren(channel, 'wp:tag')
    .map((tag) => ({
      slug: normalizeText(childText(tag, 'wp:tag_slug')),
      name: normalizeText(childText(tag, 'wp:tag_name')),
    }))
    .filter((tag) => tag.slug && tag.name)

  const posts = items
    .filter((item) => childText(item, 'wp:post_type') === 'post')
    .map((item) => {
      const date = parseIso(childText(item, 'wp:post_date'), childText(item, 'wp:post_date_gmt'))
      const updatedAt = parseIso(childText(item, 'wp:post_date'), childText(item, 'wp:post_date_gmt'))
      const featuredImage = attachments.get(thumbnailId(item))
      return {
        id: childText(item, 'wp:post_id'),
        title: childText(item, 'title'),
        slug: childText(item, 'wp:post_name'),
        status: childText(item, 'wp:status'),
        date,
        updatedAt,
        excerptHtml: childText(item, 'excerpt:encoded'),
        contentHtml: childText(item, 'content:encoded'),
        authorLogin: childText(item, 'dc:creator'),
        categorySlugs: termSlugs(item, 'category'),
        tagSlugs: termSlugs(item, 'post_tag'),
        ...(featuredImage ? { featuredImage } : {}),
      }
    })
    .filter((post) => post.id && (post.title || post.contentHtml || post.excerptHtml))

  return {
    siteTitle: childText(channel, 'title'),
    siteUrl: childText(channel, 'link'),
    authors,
    categories,
    tags,
    posts,
  }
}
