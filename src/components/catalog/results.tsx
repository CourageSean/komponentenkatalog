import Link from 'next/link'
import { describeRequirement } from '@/catalog/describe'
import type { CatalogFilter } from '@/catalog/filter'
import { type Dictionary, parametersFor } from '@/catalog/model'
import { PAGE_SIZE, type SearchResult } from '@/catalog/search'
import { formatCount } from '@/lib/format'
import { catalogHref } from '@/lib/links'

export function describeTotal(filter: CatalogFilter, total: number, all: number): string {
  const topic = filter.text ? ` zu „${filter.text}“` : ''
  const isFiltered = filter.manufacturers.length > 0 || Object.keys(filter.requirements).length > 0
  if (all === 0) return `Keine Treffer${topic}`
  if (!isFiltered) return `${formatCount(all)} Treffer${topic}`
  return `${formatCount(total)} von ${formatCount(all)} Komponenten${topic}`
}

export function Obstacles({
  filter,
  compared,
  dictionary,
  result: { total, without },
}: {
  filter: CatalogFilter
  compared: string[]
  dictionary: Dictionary
  result: SearchResult
}) {
  const { hersteller, ...others } = without
  const { requirements } = filter
  const obstacles = parametersFor(dictionary, filter.category).flatMap((parameter) => {
    const { [parameter.key]: requirement, ...remaining } = requirements
    if (!requirement) return []
    return [
      {
        text: describeRequirement(parameter, requirement),
        hits: others[parameter.key] ?? 0,
        next: { ...filter, requirements: remaining, page: 1 },
      },
    ]
  })
  if (hersteller !== undefined) {
    const names = dictionary.manufacturers.filter(({ slug }) => filter.manufacturers.includes(slug))
    const text = `Hersteller: ${names.map(({ name }) => name).join(' oder ')}`
    obstacles.push({ text, hits: hersteller, next: { ...filter, manufacturers: [], page: 1 } })
  }

  const helpful = obstacles.filter(({ hits }) => hits > total).toSorted((a, b) => b.hits - a.hits)
  if (total === 0 && helpful.length === 0 && obstacles.length > 1) {
    return (
      <Link
        href={catalogHref({ ...filter, requirements: {}, manufacturers: [], page: 1 }, compared)}
        scroll={false}
        className="text-primary underline underline-offset-4"
      >
        Alle Anforderungen löschen
      </Link>
    )
  }
  if (total > 3 || helpful.length === 0) return null
  return (
    <section aria-labelledby="mehr-treffer" className="mt-8 max-w-prose">
      <h2 id="mehr-treffer" className="font-semibold">
        Mehr Treffer
      </h2>
      <ul className="mt-3 divide-y border-y text-sm">
        {helpful.map(({ text, hits, next }) => (
          <li key={text} className="flex items-baseline gap-4 py-2">
            <span className="w-16 text-right font-semibold">{formatCount(hits)}</span>
            <span className="flex-1">ohne „{text}“</span>
            <Link
              href={catalogHref(next, compared)}
              scroll={false}
              className="text-primary underline underline-offset-4"
            >
              Weglassen<span className="sr-only">: {text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Pagination({ filter, compared, total }: { filter: CatalogFilter; compared: string[]; total: number }) {
  const pages = Math.ceil(total / PAGE_SIZE)
  if (pages < 2) return null
  const link = (page: number, label: string) => (
    <Link href={catalogHref({ ...filter, page }, compared)} className="font-medium text-primary hover:underline">
      {label}
    </Link>
  )
  return (
    <nav aria-label="Seiten" className="mt-6 flex items-center gap-6 text-sm">
      {filter.page > 1 && link(filter.page - 1, 'Vorherige Seite')}
      <span>
        Seite {formatCount(filter.page)} von {formatCount(pages)}
      </span>
      {filter.page < pages && link(filter.page + 1, 'Nächste Seite')}
    </nav>
  )
}
