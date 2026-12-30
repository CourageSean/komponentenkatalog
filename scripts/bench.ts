import { loadDictionary } from '../src/catalog/dictionary'
import { parseFilter, type Query } from '../src/catalog/filter'
import { countFacets, searchComponents, suggestComponents } from '../src/catalog/search'
import { withActor } from '../src/db/actor'
import type { Transaction } from '../src/db/client'
import { createTestDatabase } from '../tests/db/harness'

const SIZE = Number(process.argv[2] ?? 12_000)
const ROUNDS = 40

const CASES: Record<string, Query> = {
  'Alles, ohne Filter': {},
  'Eine Kategorie': { kategorie: 'photodetektoren' },
  'Drei Anforderungen': { kategorie: 'modulatoren', wellenlaenge: 'C-Band', bandbreite: '50', einfuegedaempfung: '6' },
  'Suche: laser 1550': { q: 'laser 1550' },
  'Suche mit Tippfehler: elbfoton': { q: 'elbfoton' },
}

const database = await createTestDatabase({ size: SIZE })
const read = <T>(run: (tx: Transaction) => Promise<T>) => withActor(null, run, { database: database.app })

async function median(run: () => Promise<unknown>): Promise<string> {
  const times: number[] = []
  for (let round = 0; round < ROUNDS; round++) {
    const start = performance.now()
    await run()
    times.push(performance.now() - start)
  }
  return `${times.toSorted((a, b) => a - b)[ROUNDS / 2]?.toFixed(0)} ms`
}

try {
  const dictionary = await read(loadDictionary)
  const rows: Record<string, Record<string, string | number>> = {}
  for (const [name, query] of Object.entries(CASES)) {
    const { filter } = parseFilter(query, dictionary)
    rows[name] = {
      Treffer: (await read((tx) => searchComponents(tx, filter, dictionary))).total,
      Liste: await median(() => read((tx) => searchComponents(tx, filter, dictionary))),
      Filterzahlen: await median(() => read((tx) => countFacets(tx, filter, dictionary))),
    }
  }
  console.info(`${SIZE} components, median of ${ROUNDS}`)
  console.table(rows)
  console.info(`Suggestions while typing: ${await median(() => read((tx) => suggestComponents(tx, 'photod')))}`)
} finally {
  await database.drop()
}
