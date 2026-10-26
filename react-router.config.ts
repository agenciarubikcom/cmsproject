// Sitio público con React Router en modo framework (ADR 0026): se dibuja en el servidor (SSR) y se
// hidrata en el navegador. El panel no usa esto: sigue siendo una app de navegador (vite.config.ts).
import type { Config } from '@react-router/dev/config'

export default {
  appDirectory: 'src/site',
  buildDirectory: 'dist-site',
  ssr: true,
  // Comportamientos de React Router v8, activados desde ya (así el paso a v8 no cambia nada).
  future: {
    v8_middleware: true,
    v8_splitRouteModules: true,
    v8_viteEnvironmentApi: true,
    v8_passThroughRequests: true,
    v8_trailingSlashAwareDataRequests: true,
  },
} satisfies Config
