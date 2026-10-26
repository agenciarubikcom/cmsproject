// Elección del lector sobre publicidad y cookies (ADR 0025): preferencia de este navegador.
import { readUiPref, writeUiPref } from '../lib/localStore'

export type Consent = 'aceptado' | 'rechazado'

const PREF = 'sitio.consentimiento'
const isConsent = (v: unknown): v is Consent => v === 'aceptado' || v === 'rechazado'

export function readConsent(): Consent | null {
  return readUiPref(PREF, isConsent)
}

export function writeConsent(c: Consent): void {
  writeUiPref(PREF, c)
}
