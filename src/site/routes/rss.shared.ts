import { data } from 'react-router'

export const XML_HEADERS = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' }

export function notFound(): never {
  throw data(null, { status: 404 })
}
