/**
 * Deja un elemento a la vista (arriba del área visible si estaba fuera) moviendo solo su contenedor con scroll más cercano (no la página ni los
 * contenedores con `overflow: hidden`, que `scrollIntoView` también desplaza).
 */
export function scrollIntoContainer(el: Element | null, margin = 8): void {
  if (!el) return
  let box = el.parentElement
  while (box) {
    const oy = getComputedStyle(box).overflowY
    if ((oy === 'auto' || oy === 'scroll') && box.scrollHeight > box.clientHeight) break
    box = box.parentElement
  }
  if (!box) return
  const r = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  // Si quedó arriba o abajo del área visible, se lleva arriba (así se ve lo que sigue, p. ej. un panel recién abierto).
  if (r.top < b.top + margin || r.bottom > b.bottom - margin) box.scrollTop += r.top - b.top - margin
}
