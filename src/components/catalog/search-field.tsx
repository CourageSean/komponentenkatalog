'use client'

import { cn } from 'cn'
import { SearchIcon, XIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import type { Suggestion } from '@/catalog/search'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useCatalog } from './catalog-state'

export function SearchField() {
  const router = useRouter()
  const { filter, changeFilter } = useCatalog()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(filter.text)
  const [searched, setSearched] = useState(filter.text)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [active, setActive] = useState(-1)

  // back button
  if (filter.text !== searched) {
    setSearched(filter.text)
    setText(filter.text)
  }

  useEffect(() => {
    if (!isOpen || text.trim().length < 2) return
    const request = new AbortController()
    const timer = setTimeout(async () => {
      try {
        setSuggestions(await api.components.suggest({ text }, { signal: request.signal }))
        setActive(-1)
      } catch {
        // aborted or offline
      }
    }, 150)
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [text, isOpen])

  function search(value: string) {
    setIsOpen(false)
    setSuggestions([])
    changeFilter({ text: value.trim() })
  }

  function open({ slug }: Suggestion) {
    setIsOpen(false)
    router.push(`/komponenten/${slug}`)
  }

  function handleKey(event: KeyboardEvent) {
    const last = suggestions.length - 1
    if (event.key === 'Escape') setIsOpen(false)
    if (last < 0 || !isOpen) return
    if (event.key === 'ArrowDown') setActive(active < last ? active + 1 : 0)
    else if (event.key === 'ArrowUp') setActive(active > 0 ? active - 1 : last)
    else return
    event.preventDefault()
  }

  const isListVisible = isOpen && suggestions.length > 0
  return (
    <search className="relative">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const chosen = isListVisible && suggestions[active]
          if (chosen) open(chosen)
          else search(text)
        }}
      >
        <label htmlFor={id} className="sr-only">
          Suche nach Teilenummer, Bauart oder Hersteller
        </label>
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={input}
            id={id}
            role="combobox"
            aria-expanded={isListVisible}
            aria-controls={`${id}-list`}
            aria-activedescendant={isListVisible && active >= 0 ? `${id}-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder="Teilenummer, Bauart oder Hersteller"
            className="pr-10 pl-9"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setIsOpen(event.target.value.trim().length > 1)
            }}
            onKeyDown={handleKey}
            onBlur={() => setIsOpen(false)}
          />
          {text && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Suchtext löschen"
              className="absolute top-1 right-1"
              onClick={() => {
                setText('')
                search('')
                input.current?.focus()
              }}
            >
              <XIcon />
            </Button>
          )}
        </div>
        <Button type="submit">Suchen</Button>
      </form>

      <div
        id={`${id}-list`}
        role="listbox"
        aria-label="Vorschläge"
        hidden={!isListVisible}
        className="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-input bg-background py-1 shadow-lg"
      >
        {suggestions.map((suggestion, index) => (
          <div
            key={suggestion.slug}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            tabIndex={-1}
            className={cn(
              'flex cursor-pointer flex-wrap gap-x-3 px-3 py-2 text-sm hover:bg-secondary',
              index === active && 'bg-secondary',
            )}
            // click would come after blur
            onMouseDown={(event) => {
              event.preventDefault()
              open(suggestion)
            }}
          >
            <span className="font-semibold">{suggestion.partNumber}</span>
            <span>{suggestion.title}</span>
            <span className="text-muted-foreground">{suggestion.manufacturer}</span>
          </div>
        ))}
      </div>
    </search>
  )
}
