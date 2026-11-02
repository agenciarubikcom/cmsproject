// Punto de entrada del adaptador de pagos (spec de usuarios, paywall y suscripciones, §7.1 y §7.2).
// Con credenciales de PayPal configuradas corre el proveedor real; sin ellas, el simulado, que permite
// recorrer el ciclo completo en desarrollo. El resto del sistema solo conoce `PaymentProvider`.
import { config } from '../config'
import type { PaymentProvider } from './provider'
import { PayPalProvider } from './paypal'
import { SimulatedProvider } from './simulado'

/**
 * Proveedor activo. Nunca corre el simulado si hay credenciales: una venta real jamás se registra con
 * datos inventados (§7.2).
 */
export function createPaymentProvider(): PaymentProvider {
  const paypal = new PayPalProvider()
  return paypal.configured ? paypal : new SimulatedProvider(config.siteUrl)
}

/** ¿Es el simulador? Solo entonces se habilitan las direcciones locales de aprobación (§7.2). */
export const isSimulated = (provider: PaymentProvider): provider is SimulatedProvider => provider instanceof SimulatedProvider

export type { PaymentProvider } from './provider'
export { PAYPAL_EVENT_TYPES } from './paypal'
export { SIMULATED_APPROVAL_PATH } from './simulado'
