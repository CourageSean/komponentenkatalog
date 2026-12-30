'use client'

import { useId } from 'react'
import { isSortable } from '@/catalog/filter'
import type { Parameter } from '@/catalog/model'
import { NativeSelect } from '@/components/ui/native-select'
import { useCatalog } from './catalog-state'

const ORDER = { higher: 'höchste zuerst', lower: 'niedrigste zuerst', none: 'aufsteigend' } as const

export function SortSelect({ parameters }: { parameters: Parameter[] }) {
  const { filter, changeFilter } = useCatalog()
  const id = useId()
  return (
    <div className="flex flex-1 items-center gap-2 text-sm">
      <label htmlFor={id} className="text-muted-foreground max-sm:sr-only">
        Sortieren nach
      </label>
      <NativeSelect
        id={id}
        value={filter.sort ?? ''}
        onChange={(event) => changeFilter({ sort: event.target.value || null })}
        className="flex-1 sm:w-64"
      >
        <option value="">
          {filter.text ? 'Übereinstimmung' : filter.category ? 'Bezeichnung' : 'Zuletzt geändert'}
        </option>
        {parameters
          .filter(({ key }) => isSortable(parameters, key))
          .map(({ key, label, preference }) => (
            <option key={key} value={key}>
              {label}, {ORDER[preference]}
            </option>
          ))}
      </NativeSelect>
    </div>
  )
}
