import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { parseFilter, readCompared } from '@/catalog/filter'
import { parametersFor } from '@/catalog/model'
import { CatalogState } from '@/components/catalog/catalog-state'
import { CategoryTabs } from '@/components/catalog/category-tabs'
import { CompareTray } from '@/components/catalog/compare'
import { RequirementsButton, RequirementsPanel } from '@/components/catalog/requirements-panel'
import { ResultTable } from '@/components/catalog/result-table'
import { describeTotal, Obstacles, Pagination } from '@/components/catalog/results'
import { SearchField } from '@/components/catalog/search-field'
import { SortSelect } from '@/components/catalog/sort-select'
import { catalogHref } from '@/lib/links'
import { findCategoryCounts, findComponents, findFacets, findHits, getDictionary } from '@/server/catalog'

export async function generateMetadata({ searchParams }: PageProps<'/'>): Promise<Metadata> {
  const { kategorie } = await searchParams
  const { categories } = await getDictionary()
  const category = categories.find(({ slug }) => slug === kategorie)
  // the template in the layout only reaches the pages below
  return category ? { title: { absolute: `${category.name} | Komponentenkatalog` } } : {}
}

export default function CatalogPage({ searchParams }: PageProps<'/'>) {
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <Catalog searchParams={searchParams} />
    </Suspense>
  )
}

async function Catalog({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const query = await searchParams
  const dictionary = await getDictionary()
  const { filter, problems } = parseFilter(query, dictionary)
  const parameters = parametersFor(dictionary, filter.category)

  const [result, facets, counts, compared] = await Promise.all([
    findHits(filter),
    findFacets(filter),
    findCategoryCounts(filter.text),
    findComponents(readCompared(query)),
  ])
  if (result.items.length === 0 && result.total > 0) redirect(catalogHref({ ...filter, page: 1 }, readCompared(query)))

  const all = filter.category ? (counts[filter.category] ?? 0) : Object.values(counts).reduce((a, b) => a + b, 0)
  const category = dictionary.categories.find(({ slug }) => slug === filter.category)
  const slugs = compared.map(({ slug }) => slug)

  return (
    <CatalogState filter={filter} compared={compared.map(({ slug, partNumber }) => ({ slug, partNumber }))}>
      <div className="px-4 pt-4 lg:px-6">
        <div className="max-w-3xl">
          <SearchField />
        </div>
        <div className="mt-4">
          <CategoryTabs filter={filter} compared={slugs} dictionary={dictionary} counts={counts} />
        </div>
      </div>
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
        <RequirementsPanel
          parameters={parameters}
          manufacturers={dictionary.manufacturers}
          facets={facets}
          problems={problems}
        />
        <div className="px-4 py-6 transition-opacity delay-150 group-data-pending/catalog:opacity-50 lg:px-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h1 id="treffer" tabIndex={-1} className="font-bold text-2xl tracking-tight [font-stretch:112%]">
                {category?.name ?? 'Alle Komponenten'}
              </h1>
              <p role="status">{describeTotal(filter, result.total, all)}</p>
            </div>
            <div className="flex gap-3 max-sm:w-full">
              <RequirementsButton active={Object.keys(filter.requirements).length + filter.manufacturers.length} />
              <SortSelect parameters={parameters} />
            </div>
          </div>
          {result.total > 0 && <ResultTable items={result.items} filter={filter} dictionary={dictionary} />}
          <Obstacles filter={filter} compared={slugs} dictionary={dictionary} result={result} />
          <Pagination filter={filter} compared={slugs} total={result.total} />
        </div>
      </div>
      <CompareTray />
    </CatalogState>
  )
}

function CatalogSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="px-4 pt-4 lg:px-6">
        <div className="h-10 max-w-3xl rounded-md bg-panel" />
        <div className="mt-4 h-11 border-b" />
      </div>
      <div className="min-h-screen lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="hidden bg-panel lg:block" />
        <div className="space-y-4 px-4 py-6 lg:px-6">
          <div className="h-14 w-64 bg-panel" />
          <div className="h-96 border-y" />
        </div>
      </div>
    </div>
  )
}
