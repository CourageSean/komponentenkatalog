import { asc } from 'drizzle-orm'
import type { Transaction } from '../db/client'
import * as table from '../db/schema'
import type { Dictionary } from './model'

export async function loadDictionary(tx: Transaction): Promise<Dictionary> {
  const categories = await tx.select().from(table.category).orderBy(asc(table.category.position))
  const assignments = await tx.select().from(table.categoryParameter).orderBy(asc(table.categoryParameter.position))
  const options = await tx.select().from(table.parameterOption).orderBy(asc(table.parameterOption.position))
  const manufacturers = await tx.select().from(table.manufacturer).orderBy(asc(table.manufacturer.name))
  const parameters = new Map(
    (await tx.select().from(table.parameter)).map((parameter) => [
      parameter.id,
      {
        ...parameter,
        options: options
          .filter(({ parameterId }) => parameterId === parameter.id)
          .map(({ key, label }) => ({ key, label })),
      },
    ]),
  )

  return {
    manufacturers,
    categories: categories.map(({ id, slug, name, singular }) => ({
      id,
      slug,
      name,
      singular,
      parameters: assignments
        .filter(({ categoryId }) => categoryId === id)
        .flatMap(({ parameterId, required, highlighted }) => {
          const parameter = parameters.get(parameterId)
          return parameter ? [{ ...parameter, required, highlighted }] : []
        }),
    })),
  }
}
