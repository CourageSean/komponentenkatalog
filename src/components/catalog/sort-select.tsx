'use client'

import { useId } from 'react'
import { isSortable } from '@/catalog/filter'
import type { Parameter } from '@/catalog/model'
import { OptionSelect } from '@/components/option-select'
import { useCatalog } from './catalog-state'

const ORDER = { higher: 'höchste zuerst', lower: 'niedrigste zuerst', none: 'aufsteigend' } as const

export function SortSelect({ parameters }: { parameters: Parameter[] }) {
  const { filter, changeFilter } = useCatalog()
  const id = useId()
  const options = [
    { value: '', label: filter.text ? 'Übereinstimmung' : filter.category ? 'Bezeichnung' : 'Zuletzt geändert' },
    ...parameters
      .filter(({ key }) => isSortable(parameters, key))
      .map(({ key, label, preference }) => ({ value: key, label: `${label}, ${ORDER[preference]}` })),
  ]
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
      <label htmlFor={id} className="whitespace-nowrap text-muted-foreground max-sm:sr-only">
        Sortieren nach
      </label>
      <OptionSelect
        id={id}
        options={options}
        value={filter.sort ?? ''}
        onValueChange={(sort) => changeFilter({ sort: sort || null })}
        className="flex-1 data-placeholder:text-foreground sm:w-64"
      />
    </div>
  )
}
