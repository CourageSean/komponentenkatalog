'use client'

import { useRouter } from 'next/navigation'
import { createContext, type ReactNode, use, useEffect, useOptimistic, useRef, useTransition } from 'react'
import type { CatalogFilter } from '@/catalog/filter'
import { catalogHref } from '@/lib/links'

export type ComparedPart = { slug: string; partNumber: string }
type State = { filter: CatalogFilter; compared: ComparedPart[] }

const Context = createContext<(State & { update: (change: Partial<State>) => void }) | null>(null)

// The URL is the state. Shows the new selection until the server has answered.
export function CatalogState({ filter, compared, children }: State & { children: ReactNode }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [state, setState] = useOptimistic<State>({ filter, compared })
  const isFirst = useRef(true)

  // "Alle löschen" and others disappear once clicked, and the focus with them
  // biome-ignore lint/correctness/useExhaustiveDependencies: new props mean new results
  useEffect(() => {
    if (!isFirst.current && document.activeElement === document.body) {
      document.getElementById('treffer')?.focus({ preventScroll: true })
    }
    isFirst.current = false
  }, [filter, compared])

  function update(change: Partial<State>) {
    const next = { ...state, ...change }
    startTransition(() => {
      setState(next)
      const slugs = next.compared.map(({ slug }) => slug)
      router.push(catalogHref(next.filter, slugs), { scroll: false })
    })
  }

  return (
    <Context value={{ ...state, update }}>
      <div className="group/catalog" data-pending={isPending || undefined}>
        {children}
      </div>
    </Context>
  )
}

export function useCatalog() {
  const context = use(Context)
  if (!context) throw new Error('useCatalog() belongs inside <CatalogState>')

  const { filter, compared, update } = context
  return {
    filter,
    compared,
    changeFilter: (change: Partial<CatalogFilter>) => update({ filter: { ...filter, page: 1, ...change } }),
    changeCompared: (parts: ComparedPart[]) => update({ compared: parts }),
  }
}
