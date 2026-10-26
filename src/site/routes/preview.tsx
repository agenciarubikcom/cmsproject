// `/vista-previa/<token>`: una nota sin publicar, con su diseño real (ADR 0031). El enlace lo crea quien
// puede editar la nota (panel › editor de noticias); vence y se puede revocar. Nunca se indexa ni se
// guarda en ninguna caché (tampoco en Cloudflare): cada pedido vuelve a validar el enlace.
import { data, useLoaderData, type HeadersFunction, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import type { StoredNote } from '../../features/contenidos/types'
import type { CmsUser } from '../../features/usuarios/types'
import { PreviewView } from '../previewView'
import { siteData } from '../siteData.server'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const API_URL = env.API_URL ?? 'http://127.0.0.1:3001'

export async function loader({ params }: LoaderFunctionArgs) {
  await siteData()
  const res = await fetch(`${API_URL}/api/public/preview/${encodeURIComponent(params.token ?? '')}`, { headers: { Accept: 'application/json' } })
  if (res.status === 404) throw data(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!res.ok) throw new Error(`La API respondió ${res.status}`)
  const body = (await res.json()) as { note: StoredNote; author: CmsUser | null; expiresAt: string }
  return { ...body, title: body.note.title }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => [{ title: `Vista previa: ${d?.title || 'Nota sin título'}` }, { name: 'robots', content: 'noindex, nofollow' }]

export default function PreviewRoute() {
  const { note, author, expiresAt } = useLoaderData<typeof loader>()
  return <PreviewView note={note} author={author} expiresAt={expiresAt} />
}
