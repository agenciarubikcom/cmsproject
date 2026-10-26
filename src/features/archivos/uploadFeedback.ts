import type { UploadOutcome } from './archivosStoreContext'

/** Avisos después de subir: cuántos entraron, cuáles ya estaban y por qué no entró cada uno. */
export function reportUpload(out: UploadOutcome, toast: { success: (m: string) => void; info: (m: string) => void; error: (m: string) => void }): void {
  if (out.added) toast.success(out.added === 1 ? 'Se subió 1 archivo a la biblioteca.' : `Se subieron ${out.added} archivos a la biblioteca.`)
  if (out.reused) toast.info(out.reused === 1 ? 'Ese archivo ya estaba en la biblioteca: se usa el mismo.' : `${out.reused} archivos ya estaban en la biblioteca: se usan los mismos.`)
  for (const e of out.errors.slice(0, 3)) toast.error(`“${e.name}” no se subió: ${e.error}`)
  if (out.errors.length > 3) toast.error(`Y ${out.errors.length - 3} archivos más no se subieron.`)
}
