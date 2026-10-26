import { Check } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  checked?: boolean
  danger?: boolean
  disabled?: boolean
  hint?: string
  separatorBefore?: boolean
}

interface ContextMenuProps {
  x: number
  y: number
  items: MenuItem[]
  label: string
  onClose: () => void
}

/** Menú contextual flotante (clic derecho o botón "Más acciones"). Accesible con teclado. */
export function ContextMenu({ x, y, items, label, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
    })
    // preventScroll: el menú aún no está reposicionado y enfocar no debe desplazar la página (cerraría el menú).
    el.querySelector<HTMLElement>('[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])')?.focus({ preventScroll: true })
  }, [x, y])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    // Al hacer clic en un botón parcialmente visible, el navegador lo desplaza a la vista al
    // enfocarlo y ese evento llega después de abrir el menú: se ignoran los primeros instantes.
    const openedAt = performance.now()
    const onScroll = () => {
      if (performance.now() - openedAt > 200) onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onScroll)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [onClose])

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const entries = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])
    const i = entries.indexOf(document.activeElement as HTMLElement)
    const next = e.key === 'ArrowDown' ? (i + 1) % entries.length : (i - 1 + entries.length) % entries.length
    entries[next]?.focus()
  }

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-[60] min-w-56 rounded-md border border-line-soft bg-white py-1 text-sm shadow-xl"
    >
      {items.map((item) => (
        <div key={item.label}>
          {item.separatorBefore && <div className="my-1 border-t border-line-soft" role="separator" />}
          <button
            type="button"
            role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={item.checked}
            disabled={item.disabled}
            title={item.hint}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left outline-none focus:bg-hover hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 ${
              item.danger ? 'text-danger-ink' : 'text-ink-2'
            }`}
          >
            <span className="flex size-4 items-center justify-center text-ink-muted" aria-hidden>
              {item.checked ? <Check className="size-4 text-primary" /> : item.icon}
            </span>
            <span className="flex-1">{item.label}</span>
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}
