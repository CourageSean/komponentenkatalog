import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { type ComponentDetail, createComponent, getComponents, getHistory } from '@/catalog/component'
import { loadDictionary } from '@/catalog/dictionary'
import { EMPTY_FILTER } from '@/catalog/filter'
import type { Actor, SpecValues } from '@/catalog/model'
import {
  discardDraft,
  getRevision,
  listOpenRevisions,
  publishRevision,
  type Revision,
  returnRevision,
  saveDraft,
  startRevision,
  submitRevision,
} from '@/catalog/revision'
import { searchComponents } from '@/catalog/search'
import { withActor } from '@/db/actor'
import type { Transaction } from '@/db/client'
import { ruleViolation } from '@/db/errors'
import { PEOPLE } from '../../scripts/seed'
import { createTestDatabase, type TestDatabase } from './harness'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ size: 120 })
})
afterAll(() => database.drop())

const { mira: reader, lea: editor, jonas: reviewer, tobias: otherEditor, nadja: otherReviewer } = PEOPLE

const read = <T>(actor: Actor | null, run: (tx: Transaction) => Promise<T>) =>
  withActor(actor, run, { database: database.app })
const write = <T>(actor: Actor | null, run: (tx: Transaction) => Promise<T>) =>
  withActor(actor, run, { write: true, database: database.app })

async function violation(attempt: Promise<unknown>) {
  try {
    await attempt
  } catch (error) {
    return ruleViolation(error) ?? error
  }
  return 'none'
}

const owner = async <T extends Record<string, unknown>>(query: string, values: unknown[] = []) =>
  (await database.owner.query<T>(query, values)).rows

const count = async (tx: Transaction, query: ReturnType<typeof sql>) =>
  Number((await tx.execute<{ count: string }>(sql`select count(*) from ${query}`)).rows[0]?.count)

// a different part for every test
const unusedPart = (() => {
  let slugs: string[] = []
  return async () => {
    if (slugs.length === 0) {
      const rows = await owner<{ slug: string }>(`
        select slug from catalog.component c where visibility = 'public'
        and not exists (select from catalog.revision r where r.component_id = c.id and status in ('draft', 'in_review')) order by id`)
      slugs = rows.map(({ slug }) => slug)
    }
    return slugs.pop() as string
  }
})()

async function draftBy(actor: Actor) {
  const slug = await unusedPart()
  const number = (await write(actor, (tx) => startRevision(tx, actor, slug))) as number
  const revision = await read(actor, (tx) => getRevision(tx, slug, number))
  if (!revision) throw new Error('draft not found')
  return { slug, number, id: revision.id, revision }
}

async function rename(actor: Actor, revision: Revision, title: string) {
  const { categories } = await read(null, loadDictionary)
  const parameters = categories.find(({ slug }) => slug === revision.category)?.parameters ?? []
  await write(actor, (tx) => saveDraft(tx, revision, { ...revision, title }, parameters))
}

async function submittedBy(actor: Actor) {
  const draft = await draftBy(actor)
  await write(actor, (tx) => submitRevision(tx, draft.id))
  return draft
}

describe('setup', () => {
  test('every catalogue table has RLS and a policy', async () => {
    const tables = await owner<{ name: string; secured: boolean; policies: number }>(`
      select c.relname as name, c.relrowsecurity as secured,
             (select count(*)::int from pg_policies p where p.schemaname = 'catalog' and p.tablename = c.relname) as policies
      from pg_class c where c.relnamespace = 'catalog'::regnamespace and c.relkind in ('r', 'p')`)
    expect(tables.length).toBeGreaterThan(8)
    expect(tables.filter(({ secured, policies }) => !secured || policies === 0)).toEqual([])
  })

  test('catalog_app cannot bypass RLS', async () => {
    const [role] = await owner(`
      select rolsuper, rolbypassrls, rolcreaterole,
             (select count(*)::int from pg_class where relowner = r.oid) as owned,
             (select count(*)::int from pg_auth_members where member = r.oid) as memberships
      from pg_roles r where rolname = 'catalog_app'`)
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false, rolcreaterole: false, owned: 0, memberships: 0 })
  })

  test('catalog_app cannot read passwords, catalog_auth cannot read the catalogue', async () => {
    for (const query of [
      sql`select email from auth."user"`,
      sql`select password from auth.account`,
      sql`select token from auth.session`,
    ]) {
      expect(await violation(read(reviewer, (tx) => tx.execute(query)))).toBe('forbidden')
    }
    const [access] = await owner(`select has_schema_privilege('catalog_auth', 'catalog', 'usage') as catalogue`)
    expect(access).toEqual({ catalogue: false })
  })

  test('app.user_id is gone after the transaction', async () => {
    const single = database.app.$client.options.max
    database.app.$client.options.max = 1
    const drafts = (tx: Transaction) => count(tx, sql`catalog.revision where status = 'draft'`)
    expect(await read(reviewer, drafts)).toBeGreaterThan(0)
    expect(await count(database.app as unknown as Transaction, sql`catalog.revision where status = 'draft'`)).toBe(0)
    database.app.$client.options.max = single
  })
})

describe('read access', () => {
  const nobody = { ...reader, id: 'deleted-account' }

  test.each([
    ['a visitor', null, { internal: false, unpublished: false, purchasing: false }],
    ['a deleted account', nobody, { internal: false, unpublished: false, purchasing: false }],
    ['a reader', reader, { internal: true, unpublished: false, purchasing: false }],
    ['an editor', editor, { internal: true, unpublished: true, purchasing: true }],
    ['a reviewer', reviewer, { internal: true, unpublished: true, purchasing: true }],
  ] as const)('%s', async (_, actor, expected) => {
    const seen = await read(actor, async (tx) => ({
      internal: (await count(tx, sql`catalog.component where visibility = 'internal'`)) > 0,
      unpublished: (await count(tx, sql`catalog.revision where status <> 'published'`)) > 0,
      purchasing: (await count(tx, sql`catalog.procurement`)) > 0,
    }))
    expect(seen).toEqual(expected)
  })

  test('values of internal parts are hidden too', async () => {
    const [internal] = await owner<{ slug: string; revision_id: number }>(
      `select slug, published_revision_id as revision_id from catalog.component where visibility = 'internal' limit 1`,
    )
    const values = (tx: Transaction) =>
      count(tx, sql`catalog.revision_value where revision_id = ${internal?.revision_id}`)
    expect(await read(null, values)).toBe(0)
    expect(await read(reader, values)).toBeGreaterThan(0)
    expect(await read(null, (tx) => getComponents(tx, [internal?.slug as string]))).toEqual([])
  })

  test('role changes apply immediately', async () => {
    const open = () => read(otherEditor, listOpenRevisions)
    expect(await open()).not.toBeEmpty()
    await owner(`update auth."user" set role = 'reader' where id = $1`, [otherEditor.id])
    expect(await open()).toBeEmpty()
    await owner(`update auth."user" set role = 'editor' where id = $1`, [otherEditor.id])
  })
})

describe('write access', () => {
  test('visitors and readers cannot start a revision', async () => {
    const slug = await unusedPart()
    expect(await violation(write(reader, (tx) => startRevision(tx, reader, slug)))).toBe('forbidden')
    expect(await violation(write(null, (tx) => startRevision(tx, reader, slug)))).toBe('forbidden')
  })

  test('the author has to be the current user', async () => {
    const slug = await unusedPart()
    expect(await violation(write(editor, (tx) => startRevision(tx, otherEditor, slug)))).toBe('forbidden')
  })

  test('one open revision per part', async () => {
    const { slug } = await draftBy(editor)
    expect(await violation(write(otherEditor, (tx) => startRevision(tx, otherEditor, slug)))).toBe('already_open')
  })

  test('two people start a revision at the same time', async () => {
    for (let round = 0; round < 10; round++) {
      const slug = await unusedPart()
      const results = await Promise.all(
        [editor, otherEditor].map((actor) => violation(write(actor, (tx) => startRevision(tx, actor, slug)))),
      )
      expect(results.toSorted()).toEqual(['already_open', 'none'])
    }
  })

  test('only the author can edit a draft', async () => {
    const { id, revision } = await draftBy(editor)
    const edit = (tx: Transaction) => saveDraft(tx, revision, { ...revision, title: 'x' }, [])
    expect(await violation(write(otherEditor, edit))).toBe('conflict')
    expect(await violation(write(reviewer, (tx) => discardDraft(tx, id)))).toBe('conflict')
    expect(await violation(write(otherEditor, (tx) => submitRevision(tx, id)))).toBe('conflict')
    await write(editor, (tx) => discardDraft(tx, id))
  })

  test('submitted revisions are locked', async () => {
    const { revision } = await submittedBy(editor)
    const edit = write(editor, (tx) => saveDraft(tx, revision, { ...revision, title: 'x' }, []))
    expect(await violation(edit)).toBe('conflict')
  })

  test('published values are locked', async () => {
    const [published] = await owner<{ id: number }>(
      `select published_revision_id as id from catalog.component order by id desc limit 1`,
    )
    const id = published?.id as number
    const insert = sql`insert into catalog.revision_value (revision_id, parameter_id, typ) values (${id}, 23, 1)`
    expect(await violation(write(reviewer, (tx) => tx.execute(insert)))).toBe('forbidden')
    const removed = await write(reviewer, (tx) =>
      tx.execute(sql`delete from catalog.revision_value where revision_id = ${id}`),
    )
    expect(removed.rowCount).toBe(0)
  })

  test('the status cannot be set directly', async () => {
    const { id } = await draftBy(editor)
    for (const statement of [
      sql`update catalog.revision set status = 'published' where id = ${id}`,
      sql`update catalog.revision set author_id = ${otherEditor.id} where id = ${id}`,
      sql`update catalog.component set published_revision_id = ${id}`,
      sql`select catalog.require_review(${id}, now())`,
      sql`select catalog.refresh_search(1)`,
    ]) {
      expect(await violation(write(editor, (tx) => tx.execute(statement)))).toBe('forbidden')
    }
  })
})

describe('new parts', () => {
  const part = {
    partNumber: 'EP-PD70/A',
    title: 'InGaAs-Photodiode 70 GHz',
    category: 'photodetektoren',
    manufacturer: 'elbphoton',
    internal: false,
  }

  test('are hidden until published', async () => {
    const slug = await write(editor, (tx) => createComponent(tx, editor, part))
    expect(slug).toBe('elbphoton-ep-pd70-a')
    expect(await read(reader, (tx) => getHistory(tx, slug))).toEqual([])
    expect(await read(reviewer, (tx) => getHistory(tx, slug))).toMatchObject([
      { number: 1, status: 'draft', author: editor.name },
    ])
    expect((await read(editor, (tx) => getRevision(tx, slug, 1)))?.previous).toBeNull()
  })

  test('duplicate part number in a different spelling', async () => {
    const again = (input: typeof part) => write(editor, (tx) => createComponent(tx, editor, input))
    expect(await violation(again({ ...part, partNumber: 'ep pd-70a' }))).toBe('duplicate_part_number')
    expect(await again({ ...part, partNumber: 'EP-PD7.0/A' })).toBe('elbphoton-ep-pd7-0-a')
    expect(await again({ ...part, manufacturer: 'isarwelle' })).toBe('isarwelle-ep-pd70-a')
  })

  test('disappear with their only draft', async () => {
    const add = () => write(editor, (tx) => createComponent(tx, editor, { ...part, partNumber: 'EP-TIPPFEHLER' }))
    const slug = await add()
    await owner(
      `insert into catalog.procurement (component_id, price_cents, lead_time_weeks)
       select id, 12000, 4 from catalog.component where slug = $1`,
      [slug],
    )
    const revision = await read(editor, (tx) => getRevision(tx, slug, 1))
    await write(editor, (tx) => discardDraft(tx, revision?.id as number))
    expect(await add()).toBe(slug)
  })

  test('readers cannot add parts', async () => {
    const attempt = write(reader, (tx) => createComponent(tx, reader, { ...part, partNumber: 'X-1' }))
    expect(await violation(attempt)).toBe('forbidden')
  })
})

describe('review', () => {
  test('a draft starts as a copy of the published revision', async () => {
    const { slug, number, revision } = await draftBy(editor)
    const [published] = await read(null, (tx) => getComponents(tx, [slug]))
    expect(revision.values).toEqual(published?.values as SpecValues)

    await write(editor, (tx) => saveDraft(tx, revision, { ...revision, title: 'Neu', values: {} }, []))
    const { title, summary, values } = published as ComponentDetail
    const changed = await read(reviewer, (tx) => getRevision(tx, slug, number))
    expect(changed).toMatchObject({ title: 'Neu', values: {}, previous: { title, summary, values } })
  })

  test('publishing replaces the current revision and updates the search', async () => {
    const { slug, number, id, revision } = await draftBy(editor)
    await rename(editor, revision, 'Zwitscherdiode 42 GHz')
    await write(editor, (tx) => submitRevision(tx, id))

    const dictionary = await read(null, loadDictionary)
    const find = () => read(null, (tx) => searchComponents(tx, { ...EMPTY_FILTER, text: 'Zwitscherdiode' }, dictionary))
    expect((await find()).total).toBe(0)
    await write(reviewer, async (tx) => publishRevision(tx, (await getRevision(tx, slug, number)) as Revision))
    expect((await find()).items.map((item) => item.slug)).toEqual([slug])

    const history = await owner(
      `select number, status from catalog.revision r join catalog.component c on c.id = r.component_id where slug = $1 order by number desc limit 2`,
      [slug],
    )
    expect(history.map(({ status }) => status)).toEqual(['published', 'superseded'])
  })

  test('reviewers cannot publish their own revision', async () => {
    const { revision } = await submittedBy(reviewer)
    expect(await violation(write(reviewer, (tx) => publishRevision(tx, revision)))).toBe('own_revision')
    await write(otherReviewer, (tx) => publishRevision(tx, revision))
  })

  test('the four eyes check applies to the table owner too', async () => {
    const { id } = await submittedBy(editor)
    const attempt = owner(`update catalog.revision set status = 'published', reviewer_id = author_id where id = $1`, [
      id,
    ])
    await expect(attempt).rejects.toThrow('revision_four_eyes')
  })

  test('editors cannot publish or return', async () => {
    const { revision } = await submittedBy(editor)
    expect(await violation(write(otherEditor, (tx) => publishRevision(tx, revision)))).toBe('forbidden')
    expect(await violation(write(otherEditor, (tx) => returnRevision(tx, revision, 'nein')))).toBe('forbidden')
  })

  test('a returned revision becomes a draft again', async () => {
    const { slug, number, id, revision } = await submittedBy(editor)
    await write(reviewer, (tx) => returnRevision(tx, revision, 'Bitte die Messbedingung ergänzen.'))
    const returned = await read(editor, (tx) => getRevision(tx, slug, number))
    expect(returned).toMatchObject({
      status: 'draft',
      reviewComment: 'Bitte die Messbedingung ergänzen.',
      reviewer: { name: reviewer.name },
    })
    await write(editor, (tx) => submitRevision(tx, id))
  })

  test('cannot be submitted without required values', async () => {
    const { id, revision } = await draftBy(editor)
    await write(editor, (tx) => saveDraft(tx, revision, { ...revision, values: {} }, []))
    expect(await violation(write(editor, (tx) => submitRevision(tx, id)))).toBe('incomplete')
  })

  test('nobody approves changes they have not seen', async () => {
    const { id, revision } = await submittedBy(editor)
    await write(otherReviewer, (tx) => returnRevision(tx, revision, 'Bitte die Bezeichnung prüfen.'))
    await rename(editor, revision, 'Photodiode 41 GHz')
    await write(editor, (tx) => submitRevision(tx, id))
    expect(await violation(write(reviewer, (tx) => publishRevision(tx, revision)))).toBe('conflict')
    const blind = sql`select catalog.publish_revision(${id}, null)`
    expect(await violation(write(reviewer, (tx) => tx.execute(blind)))).toBe('conflict')
  })

  test('two decisions at the same time', async () => {
    const { revision } = await submittedBy(editor)
    const results = await Promise.all([
      violation(write(reviewer, (tx) => publishRevision(tx, revision))),
      violation(write(otherReviewer, (tx) => returnRevision(tx, revision, 'zu spät'))),
    ])
    expect(results.toSorted()).toEqual(['conflict', 'none'])
  })

  test('saving an outdated draft is a conflict', async () => {
    const { revision } = await draftBy(editor)
    const save = (title: string) => write(editor, (tx) => saveDraft(tx, revision, { ...revision, title }, []))
    await save('erster Tab')
    expect(await violation(save('zweiter Tab'))).toBe('conflict')
  })
})
