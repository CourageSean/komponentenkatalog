'use client'

import { useRouter } from 'next/navigation'
import { useActionState } from 'react'
import { describedBy, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { addPart } from '@/server/revision-actions'

type Choice = { slug: string; name: string }

type Props = { categories: Choice[]; manufacturers: Choice[] }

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
  const choices = (items: Choice[]) => (
    <>
      <option value="">Bitte auswählen</option>
      {items.map(({ slug, name }) => (
        <option key={slug} value={slug}>
          {name}
        </option>
      ))}
    </>
  )

  return (
    <form action={action} className="mt-6 space-y-5">
      <FormField id="category" label="Kategorie" problem={problems?.category}>
        <NativeSelect {...field('category')}>{choices(categories)}</NativeSelect>
      </FormField>
      <FormField id="manufacturer" label="Hersteller" problem={problems?.manufacturer}>
        <NativeSelect {...field('manufacturer')}>{choices(manufacturers)}</NativeSelect>
      </FormField>
      <FormField id="partNumber" label="Teilenummer" problem={problems?.partNumber}>
        <Input {...field('partNumber')} maxLength={60} autoComplete="off" />
      </FormField>
      <FormField id="title" label="Bezeichnung" problem={problems?.title}>
        <Input {...field('title')} maxLength={160} autoComplete="off" />
      </FormField>
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="internal"
          defaultChecked={entered?.internal === 'on'}
          className="mt-0.5 size-4 accent-primary"
        />
        Nur intern sichtbar
      </label>
      {message && (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      )}
      <Button disabled={isPending}>Anlegen</Button>
    </form>
  )
}
