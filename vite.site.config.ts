// Sitio público (ADR 0025 y 0026): React Router en modo framework, dibujado en el servidor (SSR) en
// http://localhost:5175. Lee de la API solo lo publicado (/api/public/*): el servidor del sitio la llama
// directo y el navegador, por el proxy de /api. `npm run dev` lo levanta junto con la API y el panel.
// Aviso conocido y ajeno al compilar: «The `envFile` option is deprecated». Lo emite @react-router/dev 7.18
// en sus compiladores internos (Vite 8 marcó esa opción como obsoleta); se va con React Router 8 (ADR 0026).
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const api = {
  '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
  // El panel en /cms-edit del sitio, como en producción (ADR 0033): lo sirve su servidor de desarrollo.
  '/cms-edit': { target: 'http://localhost:5173', changeOrigin: false, ws: true },
}

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  // Modo 'public': repositorios de solo lectura con lo publicado (src/lib/api.ts).
  define: { 'import.meta.env.VITE_STORAGE': JSON.stringify('public') },
  server: { port: 5175, strictPort: true, proxy: api },
  // Dependencias del navegador declaradas de antemano: si Vite las descubre al cargar una página, las
  // reoptimiza y responde «Outdated Optimize Dep» al punto de entrada, y la página no se hidrata.
  // Ojo con Gridstack: en el sitio público no se usa y su paquete ESM publica imports internos sin
  // extensión, lo que rompe la resolución SSR nativa de Node si se intenta preoptimizar acá.
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'react-router', 'react-router-dom', 'lucide-react', '@tiptap/react', '@tiptap/core', '@tiptap/starter-kit', '@tiptap/extensions'],
  },
})
