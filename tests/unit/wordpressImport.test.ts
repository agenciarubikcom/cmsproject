import { describe, expect, it } from 'vitest'
import { sanitizeWordPressSlug, wordPressStatusToNoteStatus } from '../../src/features/integraciones/wordpress'

describe('importador de WordPress', () => {
  it('normaliza slugs de WordPress para las notas del CMS', () => {
    expect(sanitizeWordPressSlug('best-places-to-hike-in-north-america', 'fallback')).toBe('best-places-to-hike-in-north-america')
    expect(sanitizeWordPressSlug('Con acentos y espacios', 'fallback-slug')).toBe('fallback-slug')
    expect(sanitizeWordPressSlug('', 'otra-opcion')).toBe('otra-opcion')
  })

  it('mapea los estados editoriales de WordPress a los del CMS', () => {
    expect(wordPressStatusToNoteStatus('publish', '2016-10-01T00:00:00.000Z', Date.parse('2026-01-01T00:00:00.000Z'))).toBe('publicada')
    expect(wordPressStatusToNoteStatus('future', '2027-10-01T00:00:00.000Z')).toBe('programada')
    expect(wordPressStatusToNoteStatus('pending', '2016-10-01T00:00:00.000Z')).toBe('revision')
    expect(wordPressStatusToNoteStatus('draft', '2016-10-01T00:00:00.000Z')).toBe('borrador')
  })
})
