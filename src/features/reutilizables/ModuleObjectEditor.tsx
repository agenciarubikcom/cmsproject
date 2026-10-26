// Editor de un objeto “Módulo reutilizable” de Portada (ADR 0019): nombre del objeto, qué módulo
// muestra y los ajustes de este lugar. El objeto es el ancla; la colocación guarda módulo y ajustes.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import { usePortada } from '../portada/portadaStoreContext'
import { getTemplate, pagesUsingTemplate, templateLabel } from '../portada/selectors'
import { useModules } from './modulesStoreContext'
import { PlacementFields, type PlacementValue } from './PlacementFields'

export function ModuleObjectEditor({ objectId, templateId, onClose }: { objectId: string; templateId: string; onClose: () => void }) {
  const { data, dispatch } = usePortada()
  const { placementById, setOverrides } = useModules()
  const toast = useToast()
  const object = data.objects[objectId]
  const template = getTemplate(data, templateId)
  const placement = placementById.get(objectId)
  const [name, setName] = useState(object?.name ?? '')
  const [value, setValue] = useState<PlacementValue>({ moduleId: placement?.moduleId ?? object?.module?.moduleId ?? '', overrides: placement?.overrides ?? {} })
  const [error, setError] = useState<string | null>(null)
  if (!object || !template) return null
  const pages = pagesUsingTemplate(data, templateId)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('El nombre es obligatorio.')
    if (!value.moduleId) return setError('Elegí qué módulo muestra.')
    // Primero la colocación (módulo y ajustes); después el ancla en el borrador de Portada.
    if (!(await setOverrides(objectId, value.overrides, value.moduleId))) return setError('No se pudo guardar el ajuste.')
    dispatch({ type: 'updateObject', objectId, patch: { name: name.trim(), module: { ...object.module, moduleId: value.moduleId } } })
    toast.success(`Se actualizó “${name.trim()}”. Los ajustes ya quedaron guardados; recordá guardar la portada para el resto.`)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      width="lg"
      title={`Módulo reutilizable · ${object.name}`}
      subtitle={`Template “${templateLabel(template)}”${pages.length ? ` · lo usan ${pages.map((p) => p.name).join(', ')}` : ''}`}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form={`modobj-${objectId}`} data-testid="module-object-apply">
            Aplicar cambios
          </Button>
        </>
      }
    >
      <form id={`modobj-${objectId}`} onSubmit={(e) => void submit(e)} className="space-y-4" noValidate data-testid="module-object-editor">
        <Field label="Nombre del objeto" htmlFor={`modobj-${objectId}-name`} hint="Solo para el editor (el título visible es el del módulo o el ajuste de este lugar).">
          <TextInput id={`modobj-${objectId}-name`} value={name} onChange={(e) => setName(e.target.value)} data-autofocus />
        </Field>
        <PlacementFields idPrefix={`modobj-${objectId}`} value={value} onChange={setValue} scope="este template" />
        {error && (
          <p role="alert" className="text-sm text-danger-ink">
            {error}
          </p>
        )}
        {value.moduleId && (
          <p className="text-xs text-ink-secondary">
            Las noticias, los filtros y el estilo base se editan en el módulo:{' '}
            <Link to={`/modulos/${value.moduleId}`} className="font-semibold text-primary hover:underline">
              abrir en Módulos
            </Link>
            .
          </p>
        )}
      </form>
    </Modal>
  )
}
