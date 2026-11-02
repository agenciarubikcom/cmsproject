// Ajustes rápidos de producción (General › Código rápido): CSS y JS que se cargan en el sitio
// público solo en las páginas indicadas (portadas, notas o secciones), para no cargarlos de más.
// Pensados como parche temporal: lo definitivo se incorpora al código del proyecto.
import { useEffect } from 'react'
import type { CustomCodeScope, CustomCodeSnippet, SiteSettings } from './types'

/** Correcciones activas, con código, para un tipo de página. */
export function customCodeFor(settings: SiteSettings, scope: CustomCodeScope): CustomCodeSnippet[] {
  return settings.customCode.filter((c) => c.enabled && c.code.trim() !== '' && c.scopes.includes(scope))
}

/**
 * Dibuja las correcciones de un tipo de página. El CSS viaja como <style> (el navegador lo aplica
 * apenas se inserta, también al navegar sin recargar). El JS se agrega al montar: así corre igual en
 * la carga del servidor y en la navegación del cliente, donde el navegador no ejecuta los <script>
 * que agrega una aplicación ya cargada.
 */
export function CustomCode({ settings, scope }: { settings: SiteSettings; scope: CustomCodeScope }) {
  const snippets = customCodeFor(settings, scope)
  const styles = snippets.filter((c) => c.kind === 'css')
  const scripts = snippets.filter((c) => c.kind === 'js')
  // Solo se reagrega el JS cuando cambia el conjunto (otra corrección o su código).
  const scriptsKey = scripts.map((c) => `${c.id}:${c.code}`).join('\n')
  useEffect(() => {
    const nodes = scripts.map((c) => {
      const el = document.createElement('script')
      el.setAttribute('data-site-custom-code', c.id)
      el.textContent = c.code
      document.body.appendChild(el)
      return el
    })
    return () => nodes.forEach((el) => el.remove())
    // `scripts` se reconstruye en cada dibujado; `scriptsKey` resume si cambió.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptsKey])
  if (styles.length === 0) return null
  return (
    <>
      {styles.map((c) => (
        <style key={c.id} data-site-custom-code={c.id} dangerouslySetInnerHTML={{ __html: c.code }} />
      ))}
    </>
  )
}
