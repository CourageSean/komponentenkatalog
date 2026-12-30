'use client'

import { startTransition, useActionState } from 'react'
import { sameValue } from '@/catalog/compare'
import { describeValue } from '@/catalog/describe'
import { columnsOf, fieldName, type SpecColumn } from '@/catalog/draft-fields'
import type { CategoryParameter } from '@/catalog/model'
import type { Revision } from '@/catalog/revision'
import { formatNumber } from '@/catalog/units'
import { describedBy, FormField } from '@/components/form-field'
import { OptionSelect } from '@/components/option-select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatTime } from '@/lib/format'
import { discardRevision, type FormState, saveRevision } from '@/server/revision-actions'

export function DraftForm({ revision, parameters }: { revision: Revision; parameters: CategoryParameter[] }) {
  const { slug, number } = revision
  const [state, save, isSaving] = useActionState(saveRevision.bind(null, slug, number), {})
  const [discarded, discard, isDiscarding] = useActionState(() => discardRevision(slug, number), {})
  const isPending = isSaving || isDiscarding
  const hasProblems = Object.keys(state.problems ?? {}).length > 0

  const text = (name: 'title' | 'summary' | 'changeNote') => ({
    id: name,
    name,
    defaultValue: state.entered?.[name] ?? revision[name],
    'aria-describedby': describedBy(name),
    'aria-invalid': state.problems?.[name] !== undefined,
  })

  return (
    <form action={save} className="space-y-8">
      <input type="hidden" name="updatedAt" value={revision.updatedAt} />

      <div className="grid gap-5 lg:grid-cols-2">
        <FormField id="title" label="Bezeichnung" problem={state.problems?.title}>
          <Input {...text('title')} />
        </FormField>
        <FormField id="changeNote" label="Änderungsnotiz" problem={state.problems?.changeNote}>
          <Input {...text('changeNote')} />
        </FormField>
        <div className="lg:col-span-2">
          <FormField id="summary" label="Beschreibung" problem={state.problems?.summary}>
            <Textarea {...text('summary')} />
          </FormField>
        </div>
      </div>

      <section aria-labelledby="kennwerte">
        <h2 id="kennwerte" className="font-semibold text-lg">
          Kennwerte
        </h2>
        <p className="mt-1 text-muted-foreground text-sm">* Pflichtangabe</p>
        <div className="mt-3 divide-y border-y">
          {parameters.map((parameter) => (
            <SpecFields key={parameter.key} parameter={parameter} revision={revision} state={state} />
          ))}
        </div>
      </section>

      {(state.message || discarded.message || hasProblems) && (
        <p role="alert" className="text-destructive">
          {state.message ?? discarded.message ?? 'Bitte die markierten Angaben prüfen.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button name="intent" value="submit" disabled={isPending}>
          Zur Freigabe geben
        </Button>
        <Button name="intent" value="save" variant="outline" disabled={isPending}>
          Entwurf speichern
        </Button>
        <p role="status" className="text-muted-foreground text-sm">
          {state.savedAt && `Gespeichert um ${formatTime(state.savedAt)} Uhr`}
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="destructive" disabled={isPending} className="ml-auto">
              Entwurf verwerfen
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Entwurf verwerfen?</AlertDialogTitle>
            {!revision.previous && (
              <AlertDialogDescription>Die neue Komponente wird mit gelöscht.</AlertDialogDescription>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => startTransition(discard)}>
                Verwerfen
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </form>
  )
}

const COLUMN_LABELS = { min: 'min.', typ: 'typ.', max: 'max.', option: 'Auswahl', condition: 'Bedingung' } as const

function SpecFields({
  parameter,
  revision: { values, previous },
  state: { entered, problems },
}: {
  parameter: CategoryParameter
  revision: Revision
  state: FormState
}) {
  const { label, unit, kind, options, required } = parameter
  const value = values[parameter.key] ?? null
  const before = previous?.values[parameter.key] ?? null
  const names = (['min', 'typ', 'max', 'option'] as const).map((column) => fieldName(parameter, column))
  const problem = names.map((name) => problems?.[name]).find(Boolean)

  function field(column: SpecColumn) {
    const name = fieldName(parameter, column)
    const stored = value?.[column] ?? ''
    return {
      name,
      'aria-label': `${label}, ${COLUMN_LABELS[column]}`,
      'aria-invalid': problems?.[name] !== undefined,
      'aria-describedby': problem ? `${parameter.key}-hinweis` : undefined,
      defaultValue: entered?.[name] ?? (typeof stored === 'number' ? formatNumber(stored) : stored),
    }
  }

  return (
    <fieldset className="grid grid-cols-[repeat(3,minmax(0,1fr))_3.5rem] items-center gap-2 py-3 md:grid-cols-[14rem_repeat(3,6rem)_3.5rem_minmax(0,1fr)]">
      <legend className="sr-only">
        {label}
        {required && ', Pflichtangabe'}
      </legend>
      <span aria-hidden="true" className="font-medium text-sm max-md:col-span-4">
        {label}
        {required && ' *'}
      </span>
      {kind === 'option' ? (
        <OptionSelect
          {...field('option')}
          options={[{ value: '', label: 'Keine Angabe' }, ...options.map(({ key, label }) => ({ value: key, label }))]}
          className="col-span-4"
        />
      ) : (
        <>
          {(['min', 'typ', 'max'] as const).map((column) =>
            columnsOf(parameter).includes(column) ? (
              <Input
                key={column}
                {...field(column)}
                autoComplete="off"
                placeholder={COLUMN_LABELS[column]}
                className="text-right"
              />
            ) : (
              <span key={column} />
            ),
          )}
          <span className="text-muted-foreground text-sm">{unit}</span>
        </>
      )}
      <Input
        {...field('condition')}
        autoComplete="off"
        placeholder="Bedingung, z. B. bei 25 °C"
        maxLength={120}
        className="max-md:col-span-4"
      />
      {problem ? (
        <p id={`${parameter.key}-hinweis`} className="col-span-full text-destructive text-sm md:col-start-2">
          {problem}
        </p>
      ) : (
        previous &&
        !sameValue(value, before) && (
          <p className="col-span-full text-sm md:col-start-2">
            <span className="bg-highlight px-1 py-0.5">
              Bisher{' '}
              {before
                ? [describeValue(parameter, before), before.condition].filter(Boolean).join(', ')
                : 'keine Angabe'}
            </span>
          </p>
        )
      )}
    </fieldset>
  )
}
