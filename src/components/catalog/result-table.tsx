import { cn } from 'cn'
import { LockIcon } from 'lucide-react'
import Link from 'next/link'
import { describeValue } from '@/catalog/describe'
import type { CatalogFilter } from '@/catalog/filter'
import { type Category, type Dictionary, type Parameter, type SpecValue, spectralParameter } from '@/catalog/model'
import { intervalOf } from '@/catalog/requirement'
import type { ListItem } from '@/catalog/search'
import { findBand, formatNumber, type Interval } from '@/catalog/units'
import { SpectrumBar, SpectrumScale } from '@/components/spectrum'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import { CompareToggle } from './compare'

const MAX_COLUMNS = 5
const columnClass = (index: number) =>
  cn('hidden px-2 md:table-cell', index === 3 && 'md:hidden xl:table-cell', index === 4 && 'md:hidden 2xl:table-cell')
// fixed offset, otherwise the bars don't line up
const AXIS = 'absolute inset-y-0 right-3 left-3 xl:left-30'

export function ResultTable({
  items,
  filter,
  dictionary,
}: {
  items: ListItem[]
  filter: CatalogFilter
  dictionary: Dictionary
}) {
  const category = dictionary.categories.find(({ slug }) => slug === filter.category)
  const columns = category ? chooseColumns(category, filter) : []
  const spectral = spectralParameter(category?.parameters ?? [])
  const requirement = spectral && filter.requirements[spectral.key]
  const wanted = requirement && 'from' in requirement ? (findBand(requirement.band ?? '') ?? requirement) : undefined

  return (
    <Table>
      <caption className="sr-only">Gefundene Komponenten</caption>
      <thead className="sticky top-0 z-10 bg-background max-md:sr-only">
        <TableRow className="border-input">
          <TableHead className="w-7 px-0">
            <span className="sr-only">Vergleichen</span>
          </TableHead>
          <TableHead>Komponente</TableHead>
          <TableHead className="relative w-48 xl:w-80 2xl:w-96">
            <span className="max-xl:sr-only">Wellenlänge</span>
            <span className="block font-normal text-xs max-xl:sr-only">nm</span>
            <SpectrumScale wanted={wanted} className={cn(AXIS, 'top-auto')} />
          </TableHead>
          {columns.map(({ key, label, unit, preference }, index) => (
            <TableHead
              key={key}
              aria-sort={filter.sort !== key ? undefined : preference === 'higher' ? 'descending' : 'ascending'}
              className={cn('w-24 text-right xl:w-30', columnClass(index))}
            >
              <span className={cn('hyphens-auto', filter.requirements[key] && 'bg-highlight text-foreground')}>
                {label}
              </span>
              <span className="block font-normal text-xs">{unit || '\u00a0'}</span>
            </TableHead>
          ))}
          {!category && <TableHead className="hidden md:table-cell">Wichtigste Kennwerte</TableHead>}
        </TableRow>
      </thead>
      <tbody>
        {items.map((item) => (
          <ResultRow
            key={item.slug}
            item={item}
            category={dictionary.categories.find(({ slug }) => slug === item.category) as Category}
            columns={category ? columns : null}
            wanted={wanted}
          />
        ))}
      </tbody>
    </Table>
  )
}

function ResultRow({
  item: { slug, partNumber, title, manufacturer, internal, values },
  category: { parameters },
  columns,
  wanted,
}: {
  item: ListItem
  category: Category
  columns: Parameter[] | null
  wanted: Interval | undefined
}) {
  const spectral = spectralParameter(parameters)
  const wavelength = spectral && values[spectral.key]
  const highlights = parameters.filter(({ highlighted }) => highlighted)

  return (
    <TableRow className="hover:bg-panel">
      <TableCell className="px-0 pt-3.5">
        <CompareToggle part={{ slug, partNumber }} />
      </TableCell>
      <TableCell>
        <Link href={`/komponenten/${slug}`} className="block text-pretty font-semibold text-primary hover:underline">
          {title}
        </Link>
        <p className="text-muted-foreground text-xs">
          {partNumber}, {manufacturer}
          {internal && (
            <span className="ml-2 inline-flex items-center gap-1 text-foreground">
              <LockIcon aria-hidden="true" className="size-3" />
              Intern
            </span>
          )}
        </p>
        <div className="mt-2 space-y-2 md:hidden">
          <SpectrumBar range={intervalOf(wavelength)} wanted={wanted} className="h-4" />
          <KeyValues parameters={spectral ? [spectral, ...highlights] : highlights} values={values} />
        </div>
      </TableCell>
      <TableCell className="relative hidden md:table-cell">
        <span className="max-xl:sr-only">{spectral && wavelength && describeValue(spectral, wavelength, '')}</span>
        <div className={AXIS}>
          <SpectrumBar range={intervalOf(wavelength)} wanted={wanted} />
        </div>
      </TableCell>
      {columns ? (
        columns.map((parameter, index) => (
          <TableCell key={parameter.key} className={cn('text-right', columnClass(index))}>
            <Limit parameter={parameter} value={values[parameter.key]} />
          </TableCell>
        ))
      ) : (
        <TableCell className="hidden md:table-cell">
          <KeyValues parameters={highlights} values={values} />
        </TableCell>
      )}
    </TableRow>
  )
}

function Limit({ parameter, value }: { parameter: Parameter; value: SpecValue | undefined }) {
  if (!value) return <NoValue />
  if (parameter.kind !== 'number' || parameter.preference === 'none') return describeValue(parameter, value, '')

  const side = parameter.preference === 'lower' ? 'max' : 'min'
  const limit = value[side]
  const main = limit ?? value.typ
  if (main === null) return <NoValue />
  return (
    <>
      <span className="text-muted-foreground text-xs">{limit === null ? 'typ' : side}.</span> {formatNumber(main)}
      {limit !== null && value.typ !== null && (
        <span className="block text-muted-foreground text-xs">typ. {formatNumber(value.typ)}</span>
      )}
    </>
  )
}

function NoValue() {
  return (
    <span className="text-muted-foreground">
      <span aria-hidden="true">–</span>
      <span className="sr-only">keine Angabe</span>
    </span>
  )
}

function KeyValues({ parameters, values }: { parameters: Parameter[]; values: ListItem['values'] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs md:grid-cols-3">
      {parameters.map((parameter) => {
        const value = values[parameter.key]
        return (
          value && (
            <div key={parameter.key}>
              <dt className="hyphens-auto text-muted-foreground">{parameter.label}</dt>
              <dd>{describeValue(parameter, value)}</dd>
            </div>
          )
        )
      })}
    </dl>
  )
}

function chooseColumns({ parameters }: Category, { requirements, sort }: CatalogFilter): Parameter[] {
  const columns = parameters.filter(({ unit }) => unit !== 'nm')
  const asked = columns.filter(({ key }) => requirements[key] || sort === key)
  const others = columns.filter((parameter) => parameter.highlighted && !asked.includes(parameter))
  const chosen = [...asked, ...others].slice(0, MAX_COLUMNS)
  return columns.filter((parameter) => chosen.includes(parameter))
}
