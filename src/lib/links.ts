import type { Route } from 'next'
import { type CatalogFilter, toSearchParams } from '@/catalog/filter'

export function catalogHref(filter: CatalogFilter, compared: string[] = []): Route {
  const query = toSearchParams(filter, compared).toString()
  return (query ? `/?${query}` : '/') as Route
}

export function comparisonHref(slugs: string[]): Route {
  return `/vergleich?${new URLSearchParams(slugs.map((slug) => ['teil', slug]))}` as Route
}

// no open redirects, "/\t/example.com" and "/.//example.com" lead to other sites as well
export function localPath(path: unknown): Route {
  const base = 'http://localhost'
  const url = URL.parse(String(path ?? ''), base)
  const isLocal = url?.origin === base && !url.pathname.startsWith('//')
  return (isLocal ? url.pathname + url.search : '/') as Route
}
