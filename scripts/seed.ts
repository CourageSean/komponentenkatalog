import { parseArgs } from 'node:util'
import { hashPassword } from 'better-auth/crypto'
import { Client } from 'pg'
import { slugFor, slugify } from '../src/catalog/component'
import type { Role, SpecValue } from '../src/catalog/model'
import { GENERATORS, type SampleValues } from './mock/components'
import { CATEGORIES, type CategoryKey, MANUFACTURERS, PARAMETERS, type ParameterKey } from './mock/dictionary'
import { createRandom, type Random } from './mock/random'

export const PEOPLE = {
  mira: { id: 'mira', name: 'Mira Scholz', email: 'lesen@example.org', role: 'reader' },
  lea: { id: 'lea', name: 'Lea Brandt', email: 'redaktion@example.org', role: 'editor' },
  jonas: { id: 'jonas', name: 'Jonas Weber', email: 'freigabe@example.org', role: 'reviewer' },
  tobias: { id: 'tobias', name: 'Tobias Krämer', email: 't.kraemer@example.org', role: 'editor' },
  nadja: { id: 'nadja', name: 'Nadja Petersen', email: 'n.petersen@example.org', role: 'reviewer' },
} as const satisfies Record<string, { id: string; name: string; email: string; role: Role }>

type Person = keyof typeof PEOPLE
type RevisionRow = {
  id: number
  component_id: number
  number: number
  status: 'draft' | 'in_review' | 'published' | 'superseded'
  title: string
  summary: string
  change_note: string
  author_id: Person
  reviewer_id: Person | null
  created_at: string
  submitted_at: string | null
  decided_at: string | null
}

const NEWEST = Date.UTC(2026, 11, 18, 9)
const daysAgo = (days: number) => new Date(NEWEST - days * 86_400_000).toISOString()

export async function seed(
  connectionString: string,
  options: { size: number; password?: string | undefined },
): Promise<boolean> {
  const random = createRandom(1550)
  const client = new Client({ connectionString })
  await client.connect()
  try {
    await client.query('begin')
    const { rows } = await client.query('select exists (select from catalog.component) as filled')
    if (rows[0].filled) return false

    await insertPeople(client, options.password)
    await insertDictionary(client)
    await insertComponents(client, random, options.size)
    await client.query('commit')
    return true
  } finally {
    await client.end()
  }
}

async function insertPeople(client: Client, password: string | undefined) {
  for (const person of Object.values(PEOPLE)) {
    await client.query(
      'insert into auth."user" (id, name, email, email_verified, role) values ($1, $2, $3, true, $4)',
      [person.id, person.name, person.email, person.role],
    )
  }
  if (!password) return
  const hash = await hashPassword(password)
  for (const id of [PEOPLE.mira.id, PEOPLE.lea.id, PEOPLE.jonas.id]) {
    await client.query(
      `insert into auth.account (id, account_id, provider_id, user_id, password) values ($1, $1, 'credential', $1, $2)`,
      [id, hash],
    )
  }
}

async function insertDictionary(client: Client) {
  await insertRows(
    client,
    'catalog.manufacturer',
    { slug: 'text', name: 'text' },
    MANUFACTURERS.map((name) => ({ slug: slugify(name), name })),
  )

  const parameters = Object.entries(PARAMETERS).map(([key, parameter]) => ({
    unit: '',
    preference: 'none',
    ...parameter,
    key,
  }))
  await insertRows(
    client,
    'catalog.parameter',
    {
      id: 'smallint',
      key: 'text',
      label: 'text',
      kind: 'catalog.parameter_kind',
      unit: 'text',
      preference: 'catalog.preference',
    },
    parameters,
  )
  await insertRows(
    client,
    'catalog.parameter_option',
    { parameter_id: 'smallint', key: 'text', label: 'text', position: 'smallint' },
    parameters.flatMap((parameter) =>
      Object.entries('options' in parameter ? parameter.options : {}).map(([key, label], position) => ({
        parameter_id: parameter.id,
        key,
        label,
        position,
      })),
    ),
  )
  await insertRows(
    client,
    'catalog.category',
    { id: 'smallint', slug: 'text', name: 'text', singular: 'text', position: 'smallint' },
    Object.entries(CATEGORIES).map(([slug, category]) => ({ ...category, slug, position: category.id })),
  )
  await insertRows(
    client,
    'catalog.category_parameter',
    {
      category_id: 'smallint',
      parameter_id: 'smallint',
      position: 'smallint',
      required: 'boolean',
      highlighted: 'boolean',
    },
    Object.values(CATEGORIES).flatMap((category) =>
      category.parameters.map((key, position) => ({
        category_id: category.id,
        parameter_id: PARAMETERS[key].id,
        position,
        required: !category.optional.includes(key),
        highlighted: category.columns.includes(key),
      })),
    ),
  )
}

async function insertComponents(client: Client, random: Random, size: number) {
  const components: Record<string, unknown>[] = []
  const revisions: RevisionRow[] = []
  const values: Record<string, unknown>[] = []
  const procurement: Record<string, unknown>[] = []

  function addRevision(row: Omit<RevisionRow, 'id'>, sample: SampleValues) {
    const id = revisions.length + 1
    revisions.push({ id, ...row })
    for (const [key, value] of Object.entries(sample) as [ParameterKey, SpecValue][]) {
      const { option, ...numbers } = value
      values.push({ revision_id: id, parameter_id: PARAMETERS[key].id, ...numbers, option_key: option })
    }
    return id
  }

  for (let index = 0; index < size; index++) {
    const id = index + 1
    const category = random.weighted<CategoryKey>({
      laserdioden: 5,
      photodetektoren: 6,
      modulatoren: 4,
      verstaerker: 3,
      splitter: 2,
      filter: 3,
    })
    const sample = GENERATORS[category](random)
    const maker = random.pick(MANUFACTURERS)
    const initials = maker.split(' ').length > 1 ? maker.replace(/[^A-Z]/g, '') : maker.slice(0, 2).toUpperCase()
    const partNumber = `${initials}-${sample.code}-${String.fromCharCode(65 + (index % 26))}${Math.floor(index / 26) + 1}`
    const author: Person = random.pick(['tobias', 'lea', 'nadja'])
    const reviewer: Person = author === 'nadja' ? 'jonas' : random.pick(['jonas', 'nadja'])
    const age = random.between(20, 600)

    let number = 1
    const base = {
      component_id: id,
      title: sample.title,
      summary: sample.summary,
      author_id: author,
      reviewer_id: reviewer,
    }
    if (random.chance(0.12)) {
      const { values: before, key } = change(random, sample.values)
      const dates = { created_at: daysAgo(age + 90), submitted_at: daysAgo(age + 89), decided_at: daysAgo(age + 86) }
      addRevision({ ...base, ...dates, number, status: 'superseded', change_note: 'Ersterfassung' }, before)
      number++
      sample.values = { ...before, [key]: sample.values[key] }
    }
    const published = addRevision(
      {
        ...base,
        number,
        status: 'published',
        change_note: number === 1 ? 'Ersterfassung' : 'Werte nach neuem Datenblatt berichtigt',
        created_at: daysAgo(age),
        submitted_at: daysAgo(age - 1),
        decided_at: daysAgo(age - 4),
      },
      sample.values,
    )

    const open = OPEN_REVISIONS[index]
    if (open) {
      const { values: proposal, key } = change(random, sample.values)
      addRevision(
        {
          ...base,
          number: number + 1,
          status: open.status,
          change_note: open.note.replace('{Kennwert}', PARAMETERS[key].label),
          author_id: open.author,
          reviewer_id: null,
          created_at: daysAgo(9 - (index % 7)),
          submitted_at: open.status === 'in_review' ? daysAgo(8 - (index % 7)) : null,
          decided_at: null,
        },
        proposal,
      )
    }

    components.push({
      id,
      slug: slugFor(slugify(maker), partNumber),
      part_number: partNumber,
      category_id: CATEGORIES[category].id,
      manufacturer_id: MANUFACTURERS.indexOf(maker) + 1,
      visibility: random.chance(0.05) ? 'internal' : 'public',
      created_by: author,
      published,
    })
    procurement.push({
      component_id: id,
      price_cents: Math.round(random.logBetween(...sample.price) / 5) * 500,
      lead_time_weeks: Math.round(random.between(2, 26)),
      note: random.chance(0.15) ? 'Rahmenvertrag, Bestellung über den Einkauf' : null,
    })
  }

  await insertRows(
    client,
    'catalog.component',
    {
      id: 'integer',
      slug: 'text',
      part_number: 'text',
      category_id: 'smallint',
      manufacturer_id: 'integer',
      visibility: 'catalog.visibility',
      created_by: 'text',
    },
    components,
  )
  await insertRows(
    client,
    'catalog.revision',
    {
      id: 'integer',
      component_id: 'integer',
      number: 'smallint',
      status: 'catalog.revision_status',
      title: 'text',
      summary: 'text',
      change_note: 'text',
      author_id: 'text',
      reviewer_id: 'text',
      created_at: 'timestamptz',
      submitted_at: 'timestamptz',
      decided_at: 'timestamptz',
    },
    revisions,
  )
  await insertRows(
    client,
    'catalog.revision_value',
    {
      revision_id: 'integer',
      parameter_id: 'smallint',
      min: 'double precision',
      typ: 'double precision',
      max: 'double precision',
      option_key: 'text',
      condition: 'text',
    },
    values,
  )
  await insertRows(
    client,
    'catalog.procurement',
    { component_id: 'integer', price_cents: 'integer', lead_time_weeks: 'smallint', note: 'text' },
    procurement,
  )

  await client.query(
    `update catalog.component c set published_revision_id = r.id
     from catalog.revision r where r.component_id = c.id and r.status = 'published'`,
  )
  await client.query('select count(catalog.refresh_search(id)) from catalog.component')
  for (const table of ['component', 'revision']) {
    await client.query(
      `select setval(pg_get_serial_sequence('catalog.${table}', 'id'), (select max(id) from catalog.${table}))`,
    )
  }
  await client.query('analyze')
}

const OPEN_REVISIONS: { status: 'draft' | 'in_review'; author: Person; note: string }[] = [
  { status: 'in_review', author: 'tobias', note: '{Kennwert} nach neuem Datenblatt angepasst' },
  { status: 'in_review', author: 'lea', note: '{Kennwert} im Labor nachgemessen' },
  { status: 'draft', author: 'lea', note: '{Kennwert} noch nicht bestätigt' },
  { status: 'in_review', author: 'jonas', note: '{Kennwert} nach Rückfrage beim Hersteller berichtigt' },
  { status: 'in_review', author: 'nadja', note: '{Kennwert} an Serie B angepasst' },
  { status: 'draft', author: 'tobias', note: '{Kennwert} vorläufig' },
]

function change(random: Random, values: SampleValues): { values: SampleValues; key: ParameterKey } {
  const candidates = (Object.keys(values) as ParameterKey[]).filter((key) => {
    const parameter: { kind: string; preference?: string } = PARAMETERS[key]
    return parameter.kind === 'number' && parameter.preference !== undefined
  })
  const key = random.pick(candidates)
  const factor = random.pick([0.85, 0.92, 1.08, 1.15])
  const scale = (value: number | null) => (value === null ? null : Number((value * factor).toPrecision(2)))
  const { min, typ, max, ...rest } = values[key] as SpecValue
  const [low, middle, high] = [scale(min), scale(typ), scale(max)]
  // rounding can swap them
  const known = [low, middle, high].filter((value) => value !== null).toSorted((a, b) => a - b)
  const take = (value: number | null) => (value === null ? null : (known.shift() as number))
  return { key, values: { ...values, [key]: { ...rest, min: take(low), typ: take(middle), max: take(high) } } }
}

async function insertRows(
  client: Client,
  table: string,
  columns: Record<string, string>,
  rows: Record<string, unknown>[],
) {
  const names = Object.keys(columns).join(', ')
  const types = Object.entries(columns)
    .map(([name, type]) => `${name} ${type}`)
    .join(', ')
  for (let start = 0; start < rows.length; start += 10_000) {
    await client.query(
      `insert into ${table} (${names}) overriding system value select ${names} from jsonb_to_recordset($1) as row(${types})`,
      [JSON.stringify(rows.slice(start, start + 10_000))],
    )
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { size: { type: 'string', default: '3000' } } })
  const url = process.env.DATABASE_OWNER_URL
  if (!url) throw new Error('DATABASE_OWNER_URL is not set')
  const isNew = await seed(url, { size: Number(values.size), password: process.env.DEMO_PASSWORD })
  console.info(isNew ? `Added ${values.size} components.` : 'The catalogue is not empty. Nothing was changed.')
}
