'use client'

import { XIcon } from 'lucide-react'
import Link from 'next/link'
import { MAX_COMPARED } from '@/catalog/filter'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { comparisonHref } from '@/lib/links'
import { type ComparedPart, useCatalog } from './catalog-state'

export function CompareToggle({ part }: { part: ComparedPart }) {
  const { compared, changeCompared } = useCatalog()
  const isChosen = compared.some(({ slug }) => slug === part.slug)
  return (
    <Checkbox
      aria-label={`${part.partNumber} vergleichen`}
      checked={isChosen}
      disabled={!isChosen && compared.length >= MAX_COMPARED}
      onCheckedChange={() =>
        changeCompared(isChosen ? compared.filter(({ slug }) => slug !== part.slug) : [...compared, part])
      }
    />
  )
}

export function CompareTray() {
  const { compared, changeCompared } = useCatalog()
  if (compared.length === 0) return null

  return (
    <section
      id="auswahl"
      aria-label="Ausgewählt zum Vergleichen"
      className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 bg-foreground px-4 py-3 text-background text-sm lg:px-6 [&_:focus-visible]:outline-highlight"
    >
      <ul className="flex flex-wrap gap-2">
        {compared.map((part) => (
          <li key={part.slug} className="flex items-center gap-1 rounded-sm border border-input pl-2.5">
            {part.partNumber}
            <button
              type="button"
              aria-label={`${part.partNumber} entfernen`}
              className="flex size-8 cursor-pointer items-center justify-center hover:text-highlight"
              onClick={() => changeCompared(compared.filter(({ slug }) => slug !== part.slug))}
            >
              <XIcon className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <p>
        {compared.length === 1 && 'Noch eine Komponente auswählen'}
        {compared.length === MAX_COMPARED && 'Höchstens vier'}
      </p>
      {compared.length > 1 && (
        <Button asChild variant="highlight" className="ml-auto">
          <Link href={comparisonHref(compared.map(({ slug }) => slug))}>{compared.length} Komponenten vergleichen</Link>
        </Button>
      )}
    </section>
  )
}
