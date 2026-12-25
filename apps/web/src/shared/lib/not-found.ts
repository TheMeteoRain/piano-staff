import type { RouteLocationNormalized } from 'vue-router'

/** The Page not found page at an address that leads nowhere; the address
 * stays as it was typed. */
export const notFound = ({ path, query, hash }: RouteLocationNormalized) => ({
  name: 'not-found',
  params: { path: path.split('/').slice(1) },
  query,
  hash,
})
