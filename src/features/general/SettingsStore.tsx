import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useToast } from '../../components/ui/toastContext'
import { STORAGE_MODE } from '../../lib/api'
import { createDefaultSettings } from './defaults'
import { FontLinks } from './FontLinks'
import { SettingsContext, type SettingsStatus, type SettingsStore } from './settingsStoreContext'
import { settingsRepository, type SettingsLoadResult } from './storage'
import { activeExternalFonts, buildThemeCss } from './theme'
import type { SiteSettings } from './types'
import { validateSettings } from './validation'

/** Carga la configuración del sitio y la aplica como variables CSS globales. */
export function SettingsStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: SettingsLoadResult }) {
  const [initial, setInitial] = useState<SettingsLoadResult | null>(preloaded ?? null)
  const loadOnce = useRef<Promise<SettingsLoadResult> | null>(null)
  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= settingsRepository.load()
    loadOnce.current.then((r) => !cancelled && setInitial(r)).catch(() => !cancelled && setInitial({ status: 'invalid', data: createDefaultSettings(), reason: 'No se pudo leer la configuración.' }))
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
  return <LoadedSettings initial={initial}>{children}</LoadedSettings>
}

/** Variables --site-* y fuentes externas activas de la configuración guardada. */
function SiteThemeStyle({ settings }: { settings: SiteSettings }) {
  const css = useMemo(() => buildThemeCss(settings), [settings])
  const fonts = activeExternalFonts(settings)
  // Sitio público (ADR 0026): el <head> que dibuja el servidor (root.tsx) ya trae el tema y las fuentes.
  // Nada acá, ni en el servidor ni en el navegador: si no, la hidratación no coincide y React rehace la página.
  if (STORAGE_MODE === 'public' || typeof document === 'undefined') return null
  return createPortal(
    <>
      <style id="site-theme">{css}</style>
      {/* Se descargan únicamente las fuentes activas y en uso. */}
      <FontLinks fonts={fonts} source="guardada" />
    </>,
    document.head,
  )
}

function LoadedSettings({ initial, children }: { initial: SettingsLoadResult; children: ReactNode }) {
  const toast = useToast()
  const [saved, setSaved] = useState<SiteSettings>(initial.data)
  const [draft, setDraft] = useState<SiteSettings>(initial.data)
  const [savedAt, setSavedAt] = useState<string | null>(initial.status === 'saved' ? initial.savedAt : null)
  const [saving, setSaving] = useState(false)
  const [lastError, setLastError] = useState<string | null>(null)
  const warned = useRef(false)

  useEffect(() => {
    if (initial.status === 'invalid' && !warned.current) {
      warned.current = true
      toast.error(`${initial.reason} Se usan los valores predeterminados.`)
    }
  }, [initial, toast])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])
  const errors = useMemo(() => validateSettings(draft), [draft])
  const status: SettingsStatus = saving ? 'saving' : lastError ? 'error' : dirty ? 'dirty' : 'clean'

  const update = useCallback((fn: (d: SiteSettings) => SiteSettings) => {
    setLastError(null)
    setDraft((d) => fn(structuredClone(d)))
  }, [])

  const save = useCallback(async () => {
    if (Object.keys(validateSettings(draft)).length > 0) {
      toast.error('Hay campos con errores. Revisá las secciones marcadas.')
      return false
    }
    setSaving(true)
    try {
      const result = await settingsRepository.save(draft)
      setSaved(draft)
      setSavedAt(result.savedAt)
      setLastError(null)
      toast.success('Configuración del sitio guardada.')
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setLastError(message)
      toast.error(`No se pudo guardar: ${message}. Si subiste imágenes grandes, probá con una URL.`)
      return false
    } finally {
      setSaving(false)
    }
  }, [draft, toast])

  const discard = useCallback(() => {
    setDraft(saved)
    setLastError(null)
    toast.info('Se descartaron los cambios sin guardar.')
  }, [saved, toast])

  const restoreDefaults = useCallback(() => {
    setDraft(createDefaultSettings())
    toast.info('Se cargaron los valores predeterminados. Guardá para aplicarlos.')
  }, [toast])

  // Aviso del navegador al cerrar o recargar con cambios pendientes.
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const value = useMemo<SettingsStore>(
    () => ({ saved, draft, update, status, savedAt, lastError, errors, dirty, save, discard, restoreDefaults }),
    [saved, draft, update, status, savedAt, lastError, errors, dirty, save, discard, restoreDefaults],
  )
  return (
    <SettingsContext.Provider value={value}>
      <SiteThemeStyle settings={saved} />
      {children}
    </SettingsContext.Provider>
  )
}
