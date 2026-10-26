// Lo que el store de plantillas usa para leer, guardar y crear (ADR 0010). Se carga en diferido
// (import dinámico) para no sumar el modelo y las plantillas de ejemplo al paquete inicial.
export { cloneTemplate, createElement, createRegion, normalizeTemplate } from './model'
export { createDemoNoteTemplates } from './presets'
export { noteTemplatesRepository } from './storage'
