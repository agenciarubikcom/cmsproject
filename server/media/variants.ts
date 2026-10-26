// Tamaños de las imágenes de la biblioteca (ADR 0036). La primera vez que se pide un ancho, se genera una
// versión más chica en WebP (sharp) y se guarda en disco junto al original (`<medio>/_v/<id>-<ancho>.webp`);
// las siguientes se sirven desde ahí. Solo fotos (JPEG, PNG, WebP): los SVG, GIF y videos van tal cual.
// El contenido de un id nunca cambia (ADR 0023), así que una versión generada sirve para siempre.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import sharp from 'sharp'
import { IMAGE_WIDTHS } from '../../src/lib/imageSizes'
import { MEDIA_ID } from './repo'

/** Calidad de los WebP: buena para fotos, con un peso mucho menor que el original. */
const QUALITY = 78

export class MediaVariants {
  private dir: string
  /** Las que se están generando, para no hacer el mismo trabajo dos veces a la vez. */
  private pending = new Map<string, Promise<Buffer>>()
  constructor(dir: string) {
    this.dir = dir
  }

  private path(tenantId: string, id: string, width: number) {
    if (!MEDIA_ID.test(id) || !MEDIA_ID.test(tenantId)) throw new Error('Id de archivo inválido.')
    return join(this.dir, tenantId, '_v', `${id}-${width}.webp`)
  }

  /** Borra las versiones de un archivo (cuando se borra el archivo). */
  async remove(tenantId: string, id: string) {
    await Promise.all(IMAGE_WIDTHS.map((w) => rm(this.path(tenantId, id, w), { force: true })))
  }

  /** La versión de `width` px de ancho (nunca más ancha que el original), en WebP. */
  async get(tenantId: string, id: string, width: number, original: () => Promise<Buffer>): Promise<Buffer> {
    const file = this.path(tenantId, id, width)
    const cached = await readFile(file).catch(() => null)
    if (cached) return cached
    let job = this.pending.get(file)
    if (!job) {
      job = (async () => {
        const out = await sharp(await original(), { failOn: 'error' })
          .rotate() // respeta la orientación de la cámara (EXIF) y la descarta
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: QUALITY })
          .toBuffer()
        await mkdir(join(this.dir, tenantId, '_v'), { recursive: true })
        const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`
        await writeFile(tmp, out)
        await rename(tmp, file)
        return out
      })().finally(() => this.pending.delete(file))
      this.pending.set(file, job)
    }
    return job
  }
}
