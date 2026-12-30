import { z } from 'zod'
import { columnsOf, fieldName, type SpecColumn } from './draft-fields'
import type { CategoryParameter, SpecValue } from './model'
import type { DraftInput } from './revision'
import { describeParseError, parseQuantity } from './units'

const texts = z.object({
  title: z.string().trim().min(3, 'Bitte eine Bezeichnung eingeben.').max(160, 'Höchstens 160 Zeichen.'),
  summary: z.string().trim().max(2000, 'Höchstens 2000 Zeichen.'),
  changeNote: z.string().trim().max(300, 'Höchstens 300 Zeichen.'),
})

export type DraftResult = { input: DraftInput; problems: Record<string, string> }

export function readDraft(form: FormData, parameters: CategoryParameter[], { complete = false } = {}): DraftResult {
  const read = (name: string) => String(form.get(name) ?? '').trim()
  const problems: DraftResult['problems'] = {}
  const values: DraftInput['values'] = {}

  const head = { title: read('title'), summary: read('summary'), changeNote: read('changeNote') }
  for (const { path, message } of texts.safeParse(head).error?.issues ?? []) problems[String(path[0])] ??= message
  if (complete && !head.changeNote) problems.changeNote = 'Bitte eine Änderungsnotiz eingeben.'

  for (const parameter of parameters) {
    const name = (column: SpecColumn) => fieldName(parameter, column)
    const value: SpecValue = {
      min: null,
      typ: null,
      max: null,
      option: null,
      condition: read(name('condition')) || null,
    }

    if (parameter.kind === 'option') {
      const option = read(name('option'))
      if (parameter.options.some(({ key }) => key === option)) value.option = option
    }
    for (const column of columnsOf(parameter)) {
      const text = read(name(column))
      if (!text) continue
      const quantity = parseQuantity(text, parameter.unit)
      if (quantity.ok) value[column] = quantity.value
      else problems[name(column)] = describeParseError(quantity, parameter.unit)
    }

    const { min, typ, max, option } = value
    const stated = [min, typ, max].filter((limit) => limit !== null)
    if (stated.some((limit, index) => index > 0 && limit < (stated[index - 1] as number))) {
      problems[name('min')] ??= 'Die Werte müssen von min. nach max. ansteigen.'
    }
    if (parameter.kind === 'range' && stated.length === 1) {
      problems[name(min === null ? 'min' : 'max')] ??= 'Ein Bereich braucht Anfang und Ende.'
    }

    if (stated.length > 0 || option) {
      values[parameter.key] = value
      continue
    }
    const [first = 'option'] = columnsOf(parameter)
    if (value.condition) problems[name(first)] ??= 'Zu dieser Bedingung fehlt der Wert.'
    else if (complete && parameter.required) problems[name(first)] ??= 'Pflichtangabe'
  }

  return { input: { ...head, values }, problems }
}
