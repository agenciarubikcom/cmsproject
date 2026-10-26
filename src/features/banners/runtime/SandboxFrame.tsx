import { useEffect, useRef } from 'react'
import { createSandboxedFrame } from './htmlAdapter'

/**
 * Monta un snippet en un iframe sandbox (origen opaco, sin acceso al CMS). Lo usa la prueba aislada
 * del editor de banners, que el usuario activa a mano. Al desmontarse, el iframe se elimina.
 */
export function SandboxFrame({ code, width, height, title }: { code: string; width: number; height: number; title: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    const frame = createSandboxedFrame(code, { width, height, allowPopups: false, title })
    host.replaceChildren(frame)
    return () => frame.remove()
  }, [code, width, height, title])
  return <div ref={ref} data-testid="sandbox-frame" className="max-w-full overflow-hidden ring-1 ring-warning/40" style={{ width: width || '100%', height }} />
}
