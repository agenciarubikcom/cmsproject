/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'api': la API local (ADR 0023); 'public': el sitio público (ADR 0025). Sin valor: todo en el navegador. */
  readonly VITE_STORAGE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
