import { LockIcon } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { atLeastAsGoodAs } from '@/catalog/alternatives'
import type { ComponentDetail } from '@/catalog/component'
import { describeValue } from '@/catalog/describe'
import { EMPTY_FILTER } from '@/catalog/filter'
import { type Category, isStaff, spectralParameter } from '@/catalog/model'
import { intervalOf } from '@/catalog/requirement'
import { STATUS_LABELS } from '@/catalog/revision'
import { Datasheet } from '@/components/datasheet'
import { StartRevision } from '@/components/revision/start-revision'
import { SpectrumBar, SpectrumScale, SpectrumTicks } from '@/components/spectrum'
import { Button } from '@/components/ui/button'
import { formatDate, formatPrice } from '@/lib/format'
import { catalogHref } from '@/lib/links'
import { getActor } from '@/server/actor'
import { findComponent, findHistory, getDictionary } from '@/server/catalog'

type Props = PageProps<'/komponenten/[slug]'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const component = await findComponent((await params).slug)
  return { title: component ? `${component.partNumber}, ${component.title}` : 'Seite nicht gefunden' }
}

export default function ComponentPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <Suspense fallback={<div aria-hidden="true" className="h-screen" />}>
        <Component params={params} />
      </Suspense>
    </div>
  )
}

async function Component({ params }: Pick<Props, 'params'>) {
  const { slug } = await params
  const [component, { categories }, actor] = await Promise.all([findComponent(slug), getDictionary(), getActor()])
  const category = categories.find((category) => category.slug === component?.category)
  if (!component || !category) notFound()

  return (
    <>
      <Link
        href={catalogHref({ ...EMPTY_FILTER, category: category.slug })}
        className="text-primary text-sm hover:underline"
      >
        {category.name}
      </Link>
      <h1 className="mt-1 font-bold text-3xl tracking-tight [font-stretch:112%]">{component.title}</h1>
      <p className="mt-1 text-muted-foreground">
        {component.partNumber} von {component.manufacturer}
        {component.internal && (
          <span className="ml-3 inline-flex items-center gap-1 text-foreground text-sm">
            <LockIcon aria-hidden="true" className="size-3.5" />
            Intern
          </span>
        )}
      </p>
      <Wavelength component={component} category={category} />

      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="kennwerte">
          <h2 id="kennwerte" className="mb-2 font-semibold text-lg">
            Kennwerte
          </h2>
          <Datasheet parameters={category.parameters} values={component.values} />
        </section>

        <aside className="space-y-8 text-sm">
          {component.summary && <p className="text-base">{component.summary}</p>}
          <section aria-labelledby="alternativen">
            <h2 id="alternativen" className="font-semibold text-base">
              Alternativen
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={catalogHref(atLeastAsGoodAs(component.values, category), [slug])}>
                  Gleichwertige suchen
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={catalogHref({ ...EMPTY_FILTER, category: category.slug }, [slug])}>Vergleichen</Link>
              </Button>
            </div>
          </section>
          {component.procurement && <Procurement {...component.procurement} />}
          {isStaff(actor) ? (
            <History slug={slug} />
          ) : (
            component.publishedAt && <p className="text-muted-foreground">Stand: {formatDate(component.publishedAt)}</p>
          )}
        </aside>
      </div>
    </>
  )
}

function Wavelength({ component, category }: { component: ComponentDetail; category: Category }) {
  const parameter = spectralParameter(category.parameters)
  const value = parameter && component.values[parameter.key]
  if (!value) return null
  return (
    <div className="mt-6">
      <SpectrumScale />
      <SpectrumBar range={intervalOf(value)} className="h-12 border-y" />
      <SpectrumTicks />
      <p className="mt-2 text-sm">
        {parameter.label} {describeValue(parameter, value)}
      </p>
    </div>
  )
}

function Procurement({ priceCents, leadTimeWeeks, note }: NonNullable<ComponentDetail['procurement']>) {
  return (
    <section aria-labelledby="beschaffung">
      <h2 id="beschaffung" className="flex items-center gap-1.5 font-semibold text-base">
        <LockIcon aria-hidden="true" className="size-3.5" />
        Beschaffung
      </h2>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Preis</dt>
        <dd>{formatPrice(priceCents)}</dd>
        <dt className="text-muted-foreground">Lieferzeit</dt>
        <dd>{leadTimeWeeks} Wochen</dd>
      </dl>
      {note && <p className="mt-2">{note}</p>}
    </section>
  )
}

async function History({ slug }: { slug: string }) {
  const history = await findHistory(slug)
  const isOpen = history.some(({ status }) => status === 'draft' || status === 'in_review')
  return (
    <section aria-labelledby="revisionen">
      <h2 id="revisionen" className="font-semibold text-base">
        Revisionen
      </h2>
      <ol className="mt-1 divide-y">
        {history.map(({ number, status, changeNote, author, reviewer, decidedAt }) => (
          <li key={number} className="py-2">
            <Link href={`/redaktion/${slug}/${number}`} className="font-medium text-primary hover:underline">
              Revision {number}
            </Link>
            <span className="ml-2 text-muted-foreground">{STATUS_LABELS[status]}</span>
            <p>{changeNote}</p>
            <p className="text-muted-foreground text-xs">
              {author}
              {reviewer && decidedAt && `, freigegeben von ${reviewer} am ${formatDate(decidedAt)}`}
            </p>
          </li>
        ))}
      </ol>
      {!isOpen && <StartRevision slug={slug} />}
    </section>
  )
}
