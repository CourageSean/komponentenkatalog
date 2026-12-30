import { cn } from 'cn'
import Link from 'next/link'
import { type CatalogFilter, inCategory } from '@/catalog/filter'
import type { Dictionary } from '@/catalog/model'
import { formatCount } from '@/lib/format'
import { catalogHref } from '@/lib/links'

export function CategoryTabs({
  filter,
  compared,
  dictionary,
  counts,
}: {
  filter: CatalogFilter
  compared: string[]
  dictionary: Dictionary
  counts: Record<string, number>
}) {
  const all = Object.values(counts).reduce((sum, count) => sum + count, 0)
  const tabs = [
    { slug: null, name: 'Alle', count: all },
    ...dictionary.categories.map(({ slug, name }) => ({ slug, name, count: counts[slug] ?? 0 })),
  ]
  return (
    <nav aria-label="Kategorien" className="-mx-4 overflow-x-auto border-b px-4 lg:mx-0 lg:px-0">
      <ul className="flex">
        {tabs.map(({ slug, name, count }) => {
          const isCurrent = slug === filter.category
          return (
            <li key={name}>
              <Link
                href={catalogHref(inCategory(filter, slug, dictionary), compared)}
                scroll={false}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'aria-[current=page]:[scroll-initial-target:nearest]',
                  '-mb-px flex items-baseline gap-2 whitespace-nowrap border-transparent border-b-3 px-3 py-2.5 text-sm hover:border-input focus-visible:-outline-offset-2',
                  isCurrent && 'border-primary font-semibold hover:border-primary',
                )}
              >
                {name}
                <span className="font-normal text-muted-foreground text-xs">{formatCount(count)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
