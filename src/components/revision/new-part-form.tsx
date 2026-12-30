'use client'

import { useRouter } from 'next/navigation'
import { useActionState } from 'react'
import { describedBy, FormField } from '@/components/form-field'
import { OptionSelect } from '@/components/option-select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { addPart } from '@/server/revision-actions'

type Option = { value: string; label: string }

type Props = { categories: Option[]; manufacturers: Option[] }

export function NewPartForm(props: Props) {
  // empty on every visit, Next would keep the last input and its error
  return <Form key={useRouter().bfcacheId} {...props} />
}

function Form({ categories, manufacturers }: Props) {
  const [{ message, problems, entered }, action, isPending] = useActionState(addPart, {})
  const field = (name: string) => ({
    id: name,
    name,
    required: true,
    defaultValue: entered?.[name],
    'aria-describedby': describedBy(name),
    'aria-invalid': problems?.[name] !== undefined,
  })

  return (
    <form action={action} noValidate className="mt-6 space-y-5">
      <FormField id="category" label="Kategorie" problem={problems?.category}>
        <OptionSelect {...field('category')} options={categories} placeholder="Bitte auswählen" />
      </FormField>
      <FormField id="manufacturer" label="Hersteller" problem={problems?.manufacturer}>
        <OptionSelect {...field('manufacturer')} options={manufacturers} placeholder="Bitte auswählen" />
      </FormField>
      <FormField id="partNumber" label="Teilenummer" problem={problems?.partNumber}>
        <Input {...field('partNumber')} maxLength={60} autoComplete="off" />
      </FormField>
      <FormField id="title" label="Bezeichnung" problem={problems?.title}>
        <Input {...field('title')} maxLength={160} autoComplete="off" />
      </FormField>
      <div className="flex items-center gap-2.5 text-sm">
        <Checkbox id="internal" name="internal" defaultChecked={entered?.internal === 'on'} />
        <label htmlFor="internal" className="cursor-pointer">
          Nur intern sichtbar
        </label>
      </div>
      {(message || problems) && (
        <p role="alert" className={message ? 'text-destructive text-sm' : 'sr-only'}>
          {message ?? 'Bitte die markierten Angaben prüfen.'}
        </p>
      )}
      <Button disabled={isPending}>Anlegen</Button>
    </form>
  )
}
