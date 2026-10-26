import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { STORAGE_MODE } from '../../lib/api'
import { mediaDbAvailable } from '../../lib/mediaDb'
import { forgetMediaUrl, primeMediaUrl } from '../../lib/mediaUrl'
import { ArchivosContext, type ArchivosStore, type MediaPatch, type UploadOutcome } from './archivosStoreContext'
import { demoMediaFiles } from './demo'
import { inspectMediaFile } from './inspect'
import { cleanTags, MEDIA_LIMITS, nameFromFile, validateAssetMeta } from './model'
import { browserMediaRepository, mediaRepository } from './storage'
import type { MediaAsset } from './types'

/** Biblioteca cargada (el sitio la arma con lo publicado, ADR 0026). */
export interface Loaded {
  assets: MediaAsset[]
  missing: Set<string>
  unavailable: string | null
  warning?: string
  browserPending?: MediaAsset[]
}

/** Con la API: lo subido antes que quedó solo en este navegador (sin los de ejemplo). */
async function pendingInBrowser(apiIds: Set<string>): Promise<MediaAsset[]> {
  if (STORAGE_MODE !== 'api' || !mediaDbAvailable()) return []
  try {
    const local = await browserMediaRepository.load()
    const withFile = new Set(await browserMediaRepository.fileIds())
    return local.data.assets.filter((a) => a.origin !== 'demo' && withFile.has(a.id) && !apiIds.has(a.id))
  } catch {
    return []
  }
}

/** Carga la biblioteca. Sin datos guardados, arranca con las ilustraciones de ejemplo. */
async function loadLibrary(): Promise<Loaded> {
  const result = await mediaRepository.load()
  if (STORAGE_MODE === 'local' && !mediaDbAvailable()) return { assets: result.data.assets, missing: new Set(result.data.assets.map((a) => a.id)), unavailable: 'Este navegador no permite guardar archivos (IndexedDB no disponible).' }
  try {
    let assets = result.data.assets
    if (result.status === 'empty') {
      // Como en los demás módulos, los ejemplos no se guardan como datos del medio hasta el primer
      // cambio (Respaldo de datos los muestra como “ejemplo”). Sus archivos sí van a IndexedDB.
      const demo = demoMediaFiles(new Date().toISOString())
      for (const { asset, blob } of demo) await mediaRepository.putFile(asset.id, blob)
      assets = demo.map((d) => d.asset)
    }
    const stored = new Set(await mediaRepository.fileIds())
    const browserPending = await pendingInBrowser(new Set(assets.map((a) => a.id)))
    return { assets, missing: new Set(assets.filter((a) => !stored.has(a.id)).map((a) => a.id)), unavailable: null, warning: result.status === 'invalid' ? result.reason : undefined, browserPending }
  } catch (err) {
    return { assets: result.data.assets, missing: new Set(), unavailable: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * Biblioteca de archivos (ADR 0016): imágenes y clips de video que se suben una vez y se usan en todo
 * el CMS por referencia (`media:<id>`). Cada cambio se guarda al confirmarlo.
 */
export function ArchivosStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: Loaded }) {
  const [initial, setInitial] = useState<Loaded | null>(preloaded ?? null)
  const once = useRef<Promise<Loaded> | null>(null)
  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    once.current ??= loadLibrary()
    void once.current.then((r) => !cancelled && setInitial(r))
    return () => {
      cancelled = true
    }
  }, [preloaded])
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedArchivos initial={initial}>{children}</LoadedArchivos>
}

function LoadedArchivos({ initial, children }: { initial: Loaded; children: ReactNode }) {
  const toast = useToast()
  const [assets, setAssets] = useState(initial.assets)
  const [missing, setMissing] = useState<ReadonlySet<string>>(initial.missing)
  const current = useRef(assets)
  const warned = useRef(false)

  useEffect(() => {
    if (warned.current) return
    warned.current = true
    if (initial.warning) toast.error(`${initial.warning} La biblioteca arranca vacía.`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: MediaAsset[]): Promise<boolean> => {
      try {
        await mediaRepository.save(next)
      } catch (err) {
        toast.error(`No se pudieron guardar los datos de la biblioteca: ${err instanceof Error ? err.message : String(err)}`)
        return false
      }
      current.current = next
      setAssets(next)
      return true
    },
    [toast],
  )

  const upload = useCallback(
    async (files: File[]): Promise<UploadOutcome> => {
      const out: UploadOutcome = { assets: [], added: 0, reused: 0, errors: [] }
      if (initial.unavailable) {
        out.errors = files.map((f) => ({ name: f.name, error: initial.unavailable as string }))
        return out
      }
      const next = [...current.current]
      const created: MediaAsset[] = []
      for (const file of files) {
        const info = await inspectMediaFile(file)
        if (!info.ok) {
          out.errors.push({ name: file.name, error: info.error })
          continue
        }
        const same = next.find((a) => a.sha256 && a.sha256 === info.sha256 && !missing.has(a.id))
        if (same) {
          out.assets.push(same)
          out.reused++
          continue
        }
        if (next.length >= MEDIA_LIMITS.assets) {
          out.errors.push({ name: file.name, error: `La biblioteca llegó al máximo de ${MEDIA_LIMITS.assets} archivos.` })
          continue
        }
        const now = new Date().toISOString()
        const asset: MediaAsset = {
          id: uid('med'),
          kind: info.kind,
          format: info.format,
          mime: info.mime,
          name: nameFromFile(file.name),
          bytes: info.bytes,
          width: info.width,
          height: info.height,
          ...(info.kind === 'video' ? { duration: info.duration } : {}),
          alt: '',
          credit: '',
          tags: [],
          sha256: info.sha256,
          origin: 'subida',
          createdAt: now,
          updatedAt: now,
        }
        try {
          await mediaRepository.putFile(asset.id, info.blob)
        } catch (err) {
          out.errors.push({ name: file.name, error: `No se pudo guardar: ${err instanceof Error ? err.message : String(err)}` })
          continue
        }
        primeMediaUrl(asset.id, info.blob)
        next.unshift(asset)
        created.push(asset)
        out.assets.push(asset)
        out.added++
      }
      if (created.length && !(await commit(next))) {
        // Sin los datos guardados, los archivos quedarían huérfanos: se borran.
        await Promise.all(created.map((a) => mediaRepository.deleteFile(a.id).catch(() => undefined)))
        return { assets: out.assets.filter((a) => !created.includes(a)), added: 0, reused: out.reused, errors: [...out.errors, ...created.map((a) => ({ name: a.name, error: 'No se guardó.' }))] }
      }
      return out
    },
    [commit, initial.unavailable, missing],
  )

  const update = useCallback(
    async (id: string, patch: MediaPatch) => {
      const asset = current.current.find((a) => a.id === id)
      if (!asset) return false
      const merged = { ...asset, ...patch, tags: patch.tags ? cleanTags(patch.tags) : asset.tags }
      merged.name = merged.name.trim()
      merged.alt = merged.alt.trim()
      merged.credit = merged.credit.trim()
      if (Object.keys(validateAssetMeta(merged)).length) return false
      return commit(current.current.map((a) => (a.id === id ? { ...merged, updatedAt: new Date().toISOString() } : a)))
    },
    [commit],
  )

  const remove = useCallback(
    async (id: string) => {
      const next = current.current.filter((a) => a.id !== id)
      if (next.length === current.current.length) return false
      if (!(await commit(next))) return false
      await mediaRepository.deleteFile(id).catch(() => undefined)
      forgetMediaUrl(id)
      setMissing((m) => {
        if (!m.has(id)) return m
        const n = new Set(m)
        n.delete(id)
        return n
      })
      return true
    },
    [commit],
  )

  const [browserPending, setBrowserPending] = useState<MediaAsset[]>(initial.browserPending ?? [])
  /** Copia a la base (con el mismo id) lo que quedó solo en este navegador. La API verifica cada archivo. */
  const copyFromBrowser = useCallback(async () => {
    const errors: { name: string; error: string }[] = []
    const copied: MediaAsset[] = []
    for (const asset of browserPending) {
      try {
        const blob = await browserMediaRepository.getFile(asset.id)
        if (!blob) throw new Error('el archivo ya no está en este navegador')
        await mediaRepository.putFile(asset.id, blob)
        copied.push(asset)
      } catch (err) {
        errors.push({ name: asset.name, error: err instanceof Error ? err.message : String(err) })
      }
    }
    if (copied.length && !(await commit([...copied, ...current.current]))) {
      await Promise.all(copied.map((a) => mediaRepository.deleteFile(a.id).catch(() => undefined)))
      return { copied: 0, errors: [...errors, ...copied.map((a) => ({ name: a.name, error: 'No se guardó.' }))] }
    }
    const done = new Set(copied.map((a) => a.id))
    setBrowserPending((p) => p.filter((a) => !done.has(a.id)))
    return { copied: copied.length, errors }
  }, [browserPending, commit])

  const value = useMemo<ArchivosStore>(
    () => ({ assets, missing, unavailable: initial.unavailable, byId: (id) => assets.find((a) => a.id === id), upload, update, remove, browserPending, copyFromBrowser }),
    [assets, missing, initial.unavailable, upload, update, remove, browserPending, copyFromBrowser],
  )
  return <ArchivosContext.Provider value={value}>{children}</ArchivosContext.Provider>
}
