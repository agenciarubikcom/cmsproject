import type { BannerProvider } from '../types'
import type { AdAdapter } from './adapters'
import { gptAdapter } from './gptAdapter'
import { htmlAdapter } from './htmlAdapter'

/** Adaptadores disponibles por proveedor. */
export const AD_ADAPTERS: Record<BannerProvider, AdAdapter> = { html: htmlAdapter, gpt: gptAdapter }
