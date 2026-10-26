import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import '@fontsource-variable/inter'
import '@fontsource-variable/schibsted-grotesk'
import './index.css'
import { apiUrl, STORAGE_MODE } from './lib/api'
import { installErrorReporter } from './lib/errorReporter'
import { startRemoteDocuments } from './lib/remoteDocuments'
import { runStartupMigrations } from './features/taxonomy/migration'
import { runUsersStartupMigration } from './features/usuarios/migration'
import { runWidgetsStartupMigration } from './features/reutilizables/migration'

const root = createRoot(document.getElementById('root')!)

// Errores del navegador al registro de Estado del sistema (ADR 0037), con la API.
if (STORAGE_MODE === 'api') installErrorReporter('panel', apiUrl('/api/public/client-error'))

async function start() {
  if (STORAGE_MODE === 'api') {
    // Con la API local (ADR 0023), los datos ya están en la base: las migraciones del navegador no
    // corren (lo que se importa con `db:import` ya viene convertido). Los documentos de Portada,
    // plantillas, módulos, menús, banners y General se traen antes de dibujar.
    await startRemoteDocuments()
  } else {
    // Antes de cargar los módulos: secciones y tags guardados como texto pasan a Categorías y Tags (ADR 0012).
    // Si ya está todo convertido, no hace nada.
    runStartupMigrations()
    // Después: los autores guardados como texto pasan a ser usuarios (ADR 0017).
    runUsersStartupMigration()
    // Por último: los widgets de Portada pasan a ser módulos reutilizables (ADR 0021).
    runWidgetsStartupMigration()
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

start().catch((err: unknown) => {
  root.render(
    <p className="p-8 text-sm text-danger-ink" role="alert">
      No se pudo iniciar el panel: {err instanceof Error ? err.message : String(err)}
    </p>,
  )
})
