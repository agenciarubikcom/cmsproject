// Historial del editor de plantillas: deshacer y rehacer sin un sistema de versiones (ADR 0010).
// Los cambios seguidos sobre el mismo campo (escribir en un input) se agrupan en un solo paso.
import type { NoteTemplate } from '../types'

export const HISTORY_LIMIT = 60
const GROUP_MS = 1000

export interface HistoryState {
  present: NoteTemplate
  past: NoteTemplate[]
  future: NoteTemplate[]
  lastKey?: string
  lastAt?: number
}

export type HistoryAction =
  | { type: 'apply'; fn: (t: NoteTemplate) => NoteTemplate; key?: string; at: number }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; template: NoteTemplate }

export function initHistory(template: NoteTemplate): HistoryState {
  return { present: template, past: [], future: [] }
}

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'apply': {
      const next = action.fn(state.present)
      if (next === state.present) return state
      const grouped = action.key !== undefined && action.key === state.lastKey && state.lastAt !== undefined && action.at - state.lastAt < GROUP_MS
      return {
        present: next,
        past: grouped ? state.past : [...state.past, state.present].slice(-HISTORY_LIMIT),
        future: [],
        lastKey: action.key,
        lastAt: action.at,
      }
    }
    case 'undo': {
      const prev = state.past[state.past.length - 1]
      if (!prev) return state
      return { present: prev, past: state.past.slice(0, -1), future: [state.present, ...state.future] }
    }
    case 'redo': {
      const [next, ...rest] = state.future
      if (!next) return state
      return { present: next, past: [...state.past, state.present], future: rest }
    }
    case 'reset':
      return initHistory(action.template)
  }
}
