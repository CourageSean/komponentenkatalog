'use client'

import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { RELATIONS } from '@/catalog/describe'
import { type FilterProblem, readRequirement, typedValue } from '@/catalog/filter'
import type { Manufacturer, Parameter } from '@/catalog/model'
import { inBand, type Requirement, requirementType } from '@/catalog/requirement'
import type { Facets } from '@/catalog/search'
import { formatInterval, type Interval, TELECOM_BANDS } from '@/catalog/units'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { formatCount } from '@/lib/format'
import { useCatalog } from './catalog-state'

const PANEL = 'anforderungen'

export function RequirementsButton({ active }: { active: number }) {
  return (
    <Button type="button" variant="outline" popoverTarget={PANEL} className="lg:hidden">
      Anforderungen
      {active > 0 && <span className="rounded-sm bg-highlight px-1.5">{active}</span>}
    </Button>
  )
}

export function RequirementsPanel({
  parameters,
  manufacturers,
  facets,
  problems,
}: {
  parameters: Parameter[]
  manufacturers: Manufacturer[]
  facets: Facets
  problems: Record<string, FilterProblem>
}) {
  const { filter, changeFilter } = useCatalog()
  const isActive = filter.manufacturers.length > 0 || Object.keys(filter.requirements).length > 0

  return (
    <section
      id={PANEL}
      popover="auto"
      aria-labelledby={`${PANEL}-titel`}
      className="fixed inset-y-0 left-0 h-dvh w-80 max-w-[90vw] space-y-6 overflow-y-auto bg-panel p-4 backdrop:bg-foreground/40 lg:static lg:block lg:h-auto lg:w-auto lg:p-6"
    >
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 id={`${PANEL}-titel`} className="font-semibold text-lg">
          Anforderungen
        </h2>
        {isActive && (
          <Button
            variant="link"
            size="inline"
            className="text-sm"
            onClick={() => changeFilter({ requirements: {}, manufacturers: [] })}
          >
            Alle löschen
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          popoverTarget={PANEL}
          popoverTargetAction="hide"
          aria-label="Schließen"
          className="lg:hidden"
        >
          <XIcon />
        </Button>
      </div>

      {parameters.map((parameter) =>
        parameter.kind === 'option' ? (
          <OptionField key={parameter.key} parameter={parameter} counts={facets.options[parameter.key] ?? {}} />
        ) : (
          <QuantityField
            key={parameter.key}
            parameter={parameter}
            extent={facets.extents[parameter.key]}
            problem={problems[parameter.key]}
          />
        ),
      )}

      <ChoiceField
        label="Hersteller"
        choices={manufacturers.map(({ slug, name }) => ({ key: slug, label: name }))}
        counts={facets.manufacturers}
        chosen={filter.manufacturers}
        onChange={(chosen) => changeFilter({ manufacturers: chosen })}
      />
    </section>
  )
}

function useRequirement({ key }: Parameter) {
  const { filter, changeFilter } = useCatalog()
  const { [key]: requirement, ...others } = filter.requirements
  return [
    requirement,
    (next: Requirement | null) => changeFilter({ requirements: next ? { ...others, [key]: next } : others }),
  ] as const
}

function QuantityField({
  parameter,
  extent,
  problem,
}: {
  parameter: Parameter
  extent: Interval | undefined
  problem: FilterProblem | undefined
}) {
  const id = useId()
  const [requirement, setRequirement] = useRequirement(parameter)
  const band = requirement && 'band' in requirement ? requirement.band : undefined
  const applied = requirement && requirement.type !== 'one_of' ? typedValue(requirement) : (problem?.input ?? '')
  const [text, setText] = useState(applied)
  const [known, setKnown] = useState(applied)
  const [message, setMessage] = useState(problem?.message)

  // normalised value (0,05 THz -> 50) or back button
  if (applied !== known) {
    setKnown(applied)
    setText(applied)
    setMessage(problem?.message)
  }

  function apply() {
    if (text === applied) return setMessage(problem?.message)
    const result = readRequirement(parameter, text)
    if (result && 'message' in result) return setMessage(result.message)
    setMessage(undefined)
    setRequirement(result)
  }

  return (
    <div>
      <Label htmlFor={id}>{parameter.label}</Label>
      <div
        className={cn(
          'mt-1.5 flex h-10 items-center gap-2 rounded-md border border-input bg-background px-3 text-base focus-within:outline-2 focus-within:outline-ring focus-within:outline-offset-2 md:text-sm',
          requirement && 'shadow-[inset_4px_0_var(--color-highlight)]',
          message && 'border-destructive',
        )}
      >
        <span id={`${id}-relation`} className="whitespace-nowrap text-muted-foreground">
          {band ? 'im' : RELATIONS[requirementType(parameter)]}
        </span>
        <input
          id={id}
          className="h-full min-w-0 flex-1 outline-none"
          autoComplete="off"
          aria-describedby={`${id}-relation ${id}-unit ${id}-hint`}
          aria-invalid={message !== undefined}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={apply}
          onKeyDown={(event) => event.key === 'Enter' && apply()}
        />
        <span id={`${id}-unit`} className="text-muted-foreground">
          {!band && parameter.unit}
        </span>
      </div>

      <p id={`${id}-hint`} className="mt-1 text-muted-foreground text-xs">
        {message ? (
          <span className="text-destructive">{message}</span>
        ) : extent ? (
          `Vorhanden: ${formatInterval(extent, parameter.unit)}`
        ) : (
          '\u00a0'
        )}
      </p>

      {parameter.unit === 'nm' && <BandButtons parameter={parameter} applied={band} onChoose={setRequirement} />}
    </div>
  )
}

function BandButtons({
  parameter,
  applied,
  onChoose,
}: {
  parameter: Parameter
  applied: string | undefined
  onChoose: (requirement: Requirement | null) => void
}) {
  return (
    <fieldset className="mt-2 flex gap-1">
      <legend className="sr-only">Wellenlängenband für {parameter.label}</legend>
      {TELECOM_BANDS.map((band) => {
        const isChosen = applied === band.name
        return (
          <button
            key={band.name}
            type="button"
            aria-pressed={isChosen}
            aria-label={`${band.name}-Band, ${formatInterval(band, 'nm')}`}
            className="h-7 flex-1 cursor-pointer rounded-sm border border-input bg-background text-xs hover:bg-secondary aria-pressed:border-foreground aria-pressed:bg-highlight aria-pressed:font-semibold"
            onClick={() => onChoose(isChosen ? null : inBand(parameter, band))}
          >
            {band.name}
          </button>
        )
      })}
    </fieldset>
  )
}

function OptionField({ parameter, counts }: { parameter: Parameter; counts: Record<string, number> }) {
  const [requirement, setRequirement] = useRequirement(parameter)
  const chosen = requirement?.type === 'one_of' ? requirement.options : []
  return (
    <ChoiceField
      label={parameter.label}
      choices={parameter.options.filter(({ key }) => key in counts || chosen.includes(key))}
      counts={counts}
      chosen={chosen}
      onChange={(options) => setRequirement(options.length > 0 ? { type: 'one_of', options } : null)}
    />
  )
}

function ChoiceField({
  label,
  choices,
  counts,
  chosen,
  onChange,
}: {
  label: string
  choices: { key: string; label: string }[]
  counts: Record<string, number>
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  const id = useId()
  if (choices.length === 0) return null
  return (
    <fieldset>
      <legend className="font-semibold text-sm">{label}</legend>
      <ul className="mt-1.5">
        {choices.map(({ key, label }) => {
          const isChosen = chosen.includes(key)
          const count = counts[key] ?? 0
          return (
            <li key={key} className="flex items-center gap-2.5 text-sm">
              <Checkbox
                id={`${id}-${key}`}
                checked={isChosen}
                onCheckedChange={() => onChange(isChosen ? chosen.filter((other) => other !== key) : [...chosen, key])}
              />
              <label
                htmlFor={`${id}-${key}`}
                className={cn(
                  'flex flex-1 cursor-pointer justify-between gap-2 py-1',
                  count === 0 && 'text-muted-foreground',
                )}
              >
                <span className={cn(isChosen && 'bg-highlight font-medium')}>{label}</span>
                <span className="text-muted-foreground">
                  {formatCount(count)}
                  <span className="sr-only"> Treffer</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
