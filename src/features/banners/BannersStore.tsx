import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SAVED_IN } from '../../lib/api'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { BannersContext, type BannersStore } from './bannersStoreContext'
import { createDemoBanners } from './mockData'
import { uniqueKey } from './model'
import { bannersRepository, type BannersLoadResult } from './storage'
import type { BannerPosition } from './types'

/**
 * Catálogo de posiciones publicitarias. Como Contenidos: cada posición se guarda al confirmar su
 * formulario (el borrador vive en el editor). Portada guarda solo referencias a estas posiciones.
 */
export function BannersStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: BannersLoadResult }) {
  const [initial, setInitial] = useState<BannersLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<BannersLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= bannersRepository.load()
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar los banners: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedBanners initial={initial}>{children}</LoadedBanners>
}

function LoadedBanners({ initial, children }: { initial: BannersLoadResult; children: ReactNode }) {
  const toast = useToast()
  const [positions, setPositions] = useState<BannerPosition[]>(initial.data.positions)
  const current = useRef(positions)
  const warned = useRef(false)

  useEffect(() => {
    if (warned.current || initial.status !== 'invalid') return
    warned.current = true
    toast.error(`${initial.reason} Se cargaron los banners de ejemplo.`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: BannerPosition[]) => {
      try {
        await bannersRepository.save(next)
        current.current = next
        setPositions(next)
        return true
      } catch (err) {
        toast.error(`No se pudo guardar ${SAVED_IN}: ${err instanceof Error ? err.message : String(err)}`)
        return false
      }
    },
    [toast],
  )

  const savePosition = useCallback(
    async (p: BannerPosition) => {
      const stamped = { ...p, updatedAt: new Date().toISOString() }
      const list = current.current
      return commit(list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? stamped : x)) : [stamped, ...list])
    },
    [commit],
  )

  const duplicatePosition = useCallback(
    async (id: string) => {
      const list = current.current
      const original = list.find((p) => p.id === id)
      if (!original) return null
      const now = new Date().toISOString()
      const copy: BannerPosition = {
        ...structuredClone(original),
        id: uid('bnr'),
        key: uniqueKey(`${original.key}-copia`, list.map((p) => p.key)),
        name: `${original.name} (copia)`.slice(0, 80),
        enabled: false,
        createdAt: now,
        updatedAt: now,
      }
      const index = list.indexOf(original)
      return (await commit([...list.slice(0, index + 1), copy, ...list.slice(index + 1)])) ? copy : null
    },
    [commit],
  )

  const setEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      const p = current.current.find((x) => x.id === id)
      return p ? savePosition({ ...p, enabled }) : false
    },
    [savePosition],
  )

  const deletePosition = useCallback(async (id: string) => commit(current.current.filter((p) => p.id !== id)), [commit])

  const restoreDemo = useCallback(async () => {
    await bannersRepository.clear()
    const demo = createDemoBanners().positions
    current.current = demo
    setPositions(demo)
    toast.success('Se restauraron los banners de ejemplo.')
  }, [toast])

  const value = useMemo<BannersStore>(() => ({ positions, savePosition, duplicatePosition, setEnabled, deletePosition, restoreDemo }), [positions, savePosition, duplicatePosition, setEnabled, deletePosition, restoreDemo])
  return <BannersContext.Provider value={value}>{children}</BannersContext.Provider>
}
