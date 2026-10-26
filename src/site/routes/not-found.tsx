// Cualquier otra dirección: 404 de verdad (ADR 0026). La página la dibuja el ErrorBoundary de root.
import { data } from 'react-router'

export function loader() {
  throw data(null, { status: 404 })
}

export default function NotFoundRoute() {
  return null
}
