import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SAVED_IN } from '../../lib/api'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { useSettings } from '../general/settingsStoreContext'
import { usePortada } from '../portada/portadaStoreContext'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { MenusContext, type MenusStore } from './menusStoreContext'
import { chooseMenu, emptyAssignments, MENU_LIMITS, MENUS_SCHEMA_VERSION, menuOverrides, menusFromLegacy, menuUsage, newMenu, resolveMenu, type MenuContext, type MenuSubject } from './model'
import { menusRepository, type MenusLoadResult } from './storage'
import type { MenuPageType, MenusData, SiteMenu } from './types'

/**
 * Menús del sitio (ADR 0022). Va dentro de Portada, Categorías y General: resuelve los destinos con
 * sus páginas y categorías. Mientras no se guardó nada, el menú principal es el que estaba en
 * General › Cabecera (convertido, sin modificar General); se guarda la primera vez que se cambia algo.
 */
export function MenusStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: MenusLoadResult }) {
  const [initial, setInitial] = useState<MenusLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<MenusLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= menusRepository.load()
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar los menús: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedMenus initial={initial}>{children}</LoadedMenus>
}

function LoadedMenus({ initial, children }: { initial: MenusLoadResult; children: ReactNode }) {
  const toast = useToast()
  const { saved: settings } = useSettings()
  const { categories } = useTaxonomy()
  const { data: portada } = usePortada()
  const context = useMemo<MenuContext>(() => ({ categories, pages: portada.pages }), [categories, portada.pages])
  const [stored, setStored] = useState<MenusData | null>(initial.status === 'saved' ? initial.data : null)
  // Sin nada guardado: el menú de General convertido (se recalcula hasta el primer guardado).
  const [firstLoad] = useState(() => new Date().toISOString())
  const data = useMemo(() => stored ?? menusFromLegacy(settings.header.menu, context, firstLoad), [stored, settings.header.menu, context, firstLoad])
  const current = useRef(data)
  useEffect(() => {
    current.current = data
  }, [data])

  const warned = useRef(false)
  useEffect(() => {
    if (warned.current || initial.status !== 'invalid') return
    warned.current = true
    toast.error(`${initial.reason} Se usa el menú de General.`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: MenusData) => {
      try {
        await menusRepository.save(next)
        current.current = next
        setStored(next)
        return true
      } catch (err) {
        toast.error(`No se pudieron guardar los menús ${SAVED_IN}: ${err instanceof Error ? err.message : String(err)}`)
        return false
      }
    },
    [toast],
  )

  const saveMenu = useCallback(
    async (menu: SiteMenu) => {
      const d = current.current
      const stamped = { ...menu, updatedAt: new Date().toISOString() }
      const menus = d.menus.some((m) => m.id === menu.id) ? d.menus.map((m) => (m.id === menu.id ? stamped : m)) : [...d.menus, stamped]
      return commit({ ...d, schemaVersion: MENUS_SCHEMA_VERSION, menus })
    },
    [commit],
  )

  const createMenu = useCallback(
    async (name: string) => {
      const d = current.current
      if (d.menus.length >= MENU_LIMITS.menus) {
        toast.error(`Se pueden tener hasta ${MENU_LIMITS.menus} menús.`)
        return null
      }
      const menu = newMenu(name, new Date().toISOString())
      return (await commit({ ...d, menus: [...d.menus, menu] })) ? menu : null
    },
    [commit, toast],
  )

  const duplicateMenu = useCallback(
    async (id: string) => {
      const d = current.current
      const original = d.menus.find((m) => m.id === id)
      if (!original || d.menus.length >= MENU_LIMITS.menus) return null
      const now = new Date().toISOString()
      const reid = (items: SiteMenu['items']): SiteMenu['items'] => items.map((i) => ({ ...i, id: uid('mnu-item'), children: reid(i.children) }))
      const copy: SiteMenu = { ...structuredClone(original), id: uid('menu'), name: `${original.name} (copia)`.slice(0, MENU_LIMITS.name), items: reid(original.items), createdAt: now, updatedAt: now }
      return (await commit({ ...d, menus: [...d.menus, copy] })) ? copy : null
    },
    [commit],
  )

  const deleteMenu = useCallback(
    async (id: string) => {
      const d = current.current
      if (menuUsage(d, id).length || menuOverrides(id, context).length) return false
      return commit({ ...d, menus: d.menus.filter((m) => m.id !== id) })
    },
    [commit, context],
  )

  const setAssignment = useCallback(
    async (type: MenuPageType, menuId: string) => {
      const d = current.current
      if (menuId && !d.menus.some((m) => m.id === menuId)) return false
      return commit({ ...d, assignments: { ...emptyAssignments(), ...d.assignments, [type]: menuId } })
    },
    [commit],
  )

  const siteMenu = useCallback((subject: MenuSubject) => resolveMenu(chooseMenu(data, subject, context.categories).menu, context), [data, context])

  const value = useMemo<MenusStore>(
    () => ({ data, context, saved: stored !== null, siteMenu, saveMenu, createMenu, duplicateMenu, deleteMenu, setAssignment }),
    [data, context, stored, siteMenu, saveMenu, createMenu, duplicateMenu, deleteMenu, setAssignment],
  )
  return <MenusContext.Provider value={value}>{children}</MenusContext.Provider>
}
