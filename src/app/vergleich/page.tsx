import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { compare, mergeParameters } from '@/catalog/compare'
import type { ComponentDetail } from '@/catalog/component'
import { describeValue } from '@/catalog/describe'
import { EMPTY_FILTER, readCompared } from '@/catalog/filter'
import { type Dictionary, spectralParameter } from '@/catalog/model'
import { intervalOf } from '@/catalog/requirement'
import { SpectrumBar, SpectrumScale, SpectrumTicks } from '@/components/spectrum'
import { Button } from '@/components/ui/button'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import { catalogHref, comparisonHref } from '@/lib/links'
import { findComponents, getDictionary } from '@/server/catalog'

export const metadata: Metadata = { title: 'Vergleich' }

export default function ComparisonPage({ searchParams }: PageProps<'/vergleich'>) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
      <h1 className="font-bold text-3xl tracking-tight [font-stretch:112%]">Vergleich</h1>
      <Suspense fallback={<div aria-hidden="true" className="h-screen" />}>
        <Comparison searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Comparison({ searchParams }: Pick<PageProps<'/vergleich'>, 'searchParams'>) {
  const query = await searchParams
  const [parts, dictionary] = await Promise.all([findComponents(readCompared(query)), getDictionary()])
  const slugs = parts.map(({ slug }) => slug)

  if (parts.length < 2) {
    return (
      <div className="mt-4 max-w-prose space-y-4">
        <p>Bitte mindestens zwei Komponenten auswählen.</p>
        <Button asChild>
          <Link href={catalogHref({ ...EMPTY_FILTER, category: parts[0]?.category ?? null }, slugs)}>Zum Katalog</Link>
        </Button>
      </div>
    )
  }

  const rows = compare(
    mergeParameters(parts.map((part) => parametersOf(part, dictionary))),
    parts.map(({ values }) => values),
  )
  const differing = rows.filter(({ differs }) => differs)
  const onlyDiffering = query.zeige === 'unterschiede'
  const views = [
    { href: comparisonHref(slugs), label: `Alle Kennwerte (${rows.length})`, isCurrent: !onlyDiffering },
    {
      href: `${comparisonHref(slugs)}&zeige=unterschiede` as Route,
      label: `Nur Unterschiede (${differing.length})`,
      isCurrent: onlyDiffering,
    },
  ]

  return (
    <>
      <Wavelengths parts={parts} dictionary={dictionary} />

      <nav aria-label="Angezeigte Kennwerte" className="mt-8 flex gap-2">
        {views.map(({ href, label, isCurrent }) => (
          <Button key={label} asChild size="sm" variant={isCurrent ? 'default' : 'outline'}>
            <Link href={href} scroll={false} aria-current={isCurrent ? 'true' : undefined}>
              {label}
            </Link>
          </Button>
        ))}
      </nav>

      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area has to be reachable with the keyboard */}
      <section aria-label="Kennwerte im Vergleich" tabIndex={0} className="relative mt-4 overflow-x-auto">
        <Table className="table-fixed" style={{ minWidth: `${10 + parts.length * 11}rem` }}>
          <caption className="sr-only">Kennwerte</caption>
          <thead>
            <TableRow className="border-input">
              <TableHead className="sticky left-0 w-40 bg-background pl-0 lg:w-56">Kennwert</TableHead>
              {parts.map((part) => (
                <TableHead key={part.slug} scope="col" className="align-top text-foreground [font-stretch:100%]">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/komponenten/${part.slug}`} className="font-semibold text-primary hover:underline">
                      {part.title}
                    </Link>
                    <Link
                      href={comparisonHref(slugs.filter((slug) => slug !== part.slug))}
                      aria-label={`${part.partNumber} aus dem Vergleich nehmen`}
                      className="-mt-1 flex size-7 shrink-0 items-center justify-center hover:bg-secondary"
                    >
                      <XIcon className="size-4" />
                    </Link>
                  </div>
                  <span className="block font-normal text-muted-foreground text-xs">
                    {part.partNumber}, {part.manufacturer}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {(onlyDiffering ? differing : rows).map(({ parameter, cells, best, conditionsDiffer }) => (
              <TableRow key={parameter.key}>
                <th scope="row" className="sticky left-0 bg-background py-2.5 pr-3 text-left font-medium">
                  {parameter.label}
                  {conditionsDiffer && (
                    <span className="block font-normal text-muted-foreground text-xs">
                      Unterschiedliche Messbedingungen
                    </span>
                  )}
                </th>
                {cells.map((value, index) => {
                  const isBest = best.includes(index)
                  return (
                    <TableCell key={parts[index]?.slug}>
                      {value ? (
                        <>
                          <span className={cn(isBest && 'bg-highlight px-1 py-0.5 font-semibold')}>
                            {describeValue(parameter, value)}
                          </span>
                          {isBest && <span className="sr-only"> (bester garantierter Wert)</span>}
                          {value.condition && (
                            <span className="mt-0.5 block text-muted-foreground text-xs">{value.condition}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Keine Angabe</span>
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </tbody>
        </Table>
      </section>
      <p className="mt-4 text-muted-foreground text-sm">
        <span className="bg-highlight px-1 py-0.5 text-foreground">Markiert</span> bester garantierter Wert
      </p>
      <Link
        href={catalogHref({ ...EMPTY_FILTER, category: parts[0]?.category ?? null }, slugs)}
        className="mt-4 inline-block font-medium text-primary text-sm hover:underline"
      >
        Weitere Komponenten auswählen
      </Link>
    </>
  )
}

const parametersOf = (part: ComponentDetail, { categories }: Dictionary) =>
  categories.find(({ slug }) => slug === part.category)?.parameters ?? []

function Wavelengths({ parts, dictionary }: { parts: ComponentDetail[]; dictionary: Dictionary }) {
  return (
    <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-sm">
      <span />
      <SpectrumScale />
      {parts.map((part) => {
        const parameter = spectralParameter(parametersOf(part, dictionary))
        const value = parameter && part.values[parameter.key]
        return (
          <div key={part.slug} className="col-span-2 grid grid-cols-subgrid items-stretch border-t">
            <span className="py-1.5">
              {part.partNumber}
              <span className="block text-muted-foreground text-xs">
                {value ? describeValue(parameter, value) : 'Keine Angabe'}
              </span>
            </span>
            <SpectrumBar range={intervalOf(value)} />
          </div>
        )
      })}
      <div className="col-span-2 grid grid-cols-subgrid border-t">
        <div className="col-start-2">
          <SpectrumTicks />
        </div>
      </div>
    </div>
  )
}
