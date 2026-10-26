// Cliente de la API local (ADR 0023). Mismo origen que el panel (Vite reenvía /api), con la cookie de
// sesión HttpOnly: el panel nunca ve ni guarda credenciales.

/**
 * De dónde salen los datos. 'api': la API local con sesión (lo fija `npm run db:setup` en .env.local);
 * 'public': el sitio público, solo lectura y solo lo publicado (ADR 0025; lo fija su configuración de
 * Vite); 'local': todo en el navegador.
 */
export const STORAGE_MODE: 'api' | 'local' | 'public' = import.meta.env.VITE_STORAGE === 'api' ? 'api' : import.meta.env.VITE_STORAGE === 'public' ? 'public' : 'local'

/** Los datos vienen del servidor (panel con la API o sitio público): los de ejemplo los carga el servidor. */
export const SERVER_DATA = STORAGE_MODE !== 'local'

/** Dónde se guarda lo que se edita, para los mensajes del panel. */
export const SAVED_IN = STORAGE_MODE === 'api' ? 'en la base' : 'en este navegador'

/**
 * Dirección del panel (ADR 0033): `/cms-edit`, en el mismo dominio del sitio. Sale de la base de Vite
 * (`base` en vite.config.ts); en el sitio público es la raíz (vacío).
 */
export const PANEL_BASE = import.meta.env.BASE_URL.replace(/\/+$/, '')

/** Dirección de una ruta de la API desde el panel: `/cms-edit/api/...` (el servidor la reenvía a la API). */
export const apiUrl = (path: string) => `${PANEL_BASE}${path}`

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string; errors?: Record<string, string> }

export class ApiUnavailableError extends Error {
  constructor() {
    super('No se pudo conectar con la API local. Revisá que esté corriendo (`npm run dev`) y que PostgreSQL esté en marcha.')
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiUnavailableError()
  }
  // Sin la API, Vite responde 502/504 o una página: no es JSON.
  const json = await res.json().catch(() => null)
  if (json === null && (res.status === 502 || res.status === 503 || res.status === 504)) throw new ApiUnavailableError()
  if (res.ok) return { ok: true, status: res.status, data: json as T }
  const err = (json ?? {}) as { error?: unknown; errors?: unknown }
  return {
    ok: false,
    status: res.status,
    error: typeof err.error === 'string' ? err.error : 'No se pudo completar la operación.',
    ...(err.errors && typeof err.errors === 'object' ? { errors: err.errors as Record<string, string> } : {}),
  }
}

/** Mensaje de error de la API al guardar (sesión vencida, conflicto, permiso o datos inválidos). */
export function apiSaveError(r: { status: number; error: string }): Error {
  if (r.status === 401) return new Error('Tu sesión venció: iniciá sesión de nuevo (no se guardó).')
  return new Error(r.error)
}

