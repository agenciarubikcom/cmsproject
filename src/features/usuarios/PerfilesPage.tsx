// /perfiles (ADR 0017): los perfiles son fijos (Propietario, Administrador, Editor, Redactor,
// Colaborador) y sus permisos se pueden ajustar en esta matriz. Propietario tiene todos, siempre.
// Cada cambio se guarda al marcarlo. ⚠️ Solo interfaz: el servidor tiene que aplicar los mismos permisos.
import { Lock, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { useToast } from '../../components/ui/toastContext'
import { surfaceClass } from '../../components/ui/uiStyles'
import { PERMISSION_GROUPS, ROLE_ORDER, ROLES, rolePermissions } from './model'
import type { PermissionId, RoleId } from './types'
import { UsersTabs } from './UsuariosPage'
import { useAccess, useUsuarios } from './usuariosStoreContext'

export function PerfilesPage() {
  const { users, roles, setRolePermissions } = useUsuarios()
  const access = useAccess()
  const confirm = useConfirm()
  const toast = useToast()
  const counts = useMemo(() => new Map(ROLE_ORDER.map((r) => [r, users.filter((u) => u.role === r).length])), [users])

  const toggle = async (role: RoleId, p: PermissionId, on: boolean) => {
    // Quitarse a uno mismo el acceso a esta pantalla: se avisa antes.
    if (!on && p === 'usuarios.gestionar' && role === access.user.role) {
      const ok = await confirm({ title: 'Quitar tu propio acceso', message: `Tu perfil (${ROLES[role].label}) dejaría de ver Usuarios y Perfiles. Un propietario puede volver a dárselo.`, confirmLabel: 'Quitar igual' })
      if (!ok) return
    }
    const current = roles[role]
    await setRolePermissions(role, on ? [...current, p] : current.filter((x) => x !== p))
  }

  const reset = async (role: RoleId) => {
    const ok = await confirm({ title: `Restablecer ${ROLES[role].label}`, message: 'Vuelve a los permisos predeterminados de este perfil.', confirmLabel: 'Restablecer', tone: 'primary' })
    if (ok && (await setRolePermissions(role, ROLES[role].defaults))) toast.success(`${ROLES[role].label}: permisos predeterminados.`)
  }

  const editable = ROLE_ORDER.filter((r) => r !== 'propietario')

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader title="Perfiles y permisos" description="Qué puede hacer cada perfil. Los perfiles son fijos; sus permisos se ajustan acá y se guardan al marcarlos. Las secciones de cada persona se eligen en Usuarios." tabs={<UsersTabs />} />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        <Notice tone="info">Los permisos solo cambian lo que muestra este panel (botones, menús y pantallas). En el producto real los tiene que controlar el servidor en cada operación.</Notice>
        <section aria-label="Matriz de permisos" className={`overflow-hidden ${surfaceClass}`}>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm" data-testid="roles-matrix">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Permiso
                  </th>
                  {ROLE_ORDER.map((r) => (
                    <th key={r} scope="col" className="w-28 px-2 py-2.5 text-center font-semibold" title={ROLES[r].description}>
                      <span className="block text-ink">{ROLES[r].label}</span>
                      <span className="block font-normal">
                        {counts.get(r) ?? 0} {counts.get(r) === 1 ? 'usuario' : 'usuarios'}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              {PERMISSION_GROUPS.map((g) => (
                <tbody key={g.module} className="divide-y divide-line-soft border-b border-line last:border-0">
                  <tr className="bg-canvas/40">
                    <th scope="colgroup" colSpan={ROLE_ORDER.length + 1} className="py-2 pr-3 pl-4 text-xs font-semibold text-ink-2">
                      {g.module}
                    </th>
                  </tr>
                  {g.permissions.map((p) => (
                    <tr key={p.id} className="hover:bg-canvas/60">
                      <th scope="row" className="py-2 pr-3 pl-4 font-normal">
                        <span className="block text-ink">{p.label}</span>
                        {p.help && <span className="block text-xs text-ink-secondary">{p.help}</span>}
                      </th>
                      {ROLE_ORDER.map((r) => {
                        const on = rolePermissions(roles, r).includes(p.id)
                        const locked = r === 'propietario'
                        return (
                          <td key={r} className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={locked}
                              onChange={(e) => void toggle(r, p.id, e.target.checked)}
                              aria-label={`${ROLES[r].label}: ${p.label}`}
                              title={locked ? 'Propietario tiene todos los permisos, siempre.' : undefined}
                              className="size-4 rounded border-line accent-primary disabled:opacity-60"
                              data-testid={`perm-${r}-${p.id}`}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot className="border-t border-line bg-canvas/40">
                <tr>
                  <td className="py-2 pr-3 pl-4 text-xs text-ink-secondary">
                    <Lock className="mr-1 inline size-3.5" aria-hidden />
                    Propietario no se puede cambiar.
                  </td>
                  <td />
                  {editable.map((r) => (
                    <td key={r} className="px-2 py-2 text-center">
                      <Button size="sm" variant="ghost" onClick={() => void reset(r)} aria-label={`Restablecer ${ROLES[r].label}`} data-testid={`role-reset-${r}`}>
                        <RotateCcw className="size-3.5" aria-hidden />
                      </Button>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
