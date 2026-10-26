/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Las pruebas no dependen de la configuración local (.env.local): el panel, en modo navegador; la API
  // se prueba aparte con PGlite (ADR 0023).
  test: { env: { VITE_STORAGE: 'local' } },
  server: {
    port: 5173,
    // Siempre 5173: la API solo acepta pedidos de este origen (ALLOWED_ORIGINS). Si está ocupado, Vite
    // avisa en lugar de pasar a otro puerto, donde todo respondería «Origen no permitido».
    strictPort: true,
    // API local (ADR 0023): mismo origen para el panel y la API, sin CORS. La cookie de sesión es de este origen.
    proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } },
  },
  preview: { proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } } },
  build: {
    rolldownOptions: {
      output: {
        // Librerías en archivos propios: cambian poco, así el navegador las conserva en caché entre
        // versiones y ningún archivo supera el límite de 500 kB.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            // Editor enriquecido (TipTap y ProseMirror): solo lo carga el editor de noticias.
            { name: 'editor', test: /node_modules[\\/](@tiptap|prosemirror-[^\\/]+|orderedmap|rope-sequence|w3c-keyname|linkifyjs)[\\/]/ },
          ],
        },
      },
    },
  },
})
