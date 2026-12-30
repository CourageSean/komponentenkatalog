import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  customType,
  doublePrecision,
  foreignKey,
  index,
  integer,
  type PgTableExtraConfigValue,
  pgPolicy,
  pgRole,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { user } from './auth'

export const catalogSchema = pgSchema('catalog')

export const appRole = pgRole('catalog_app').existing()

export const parameterKind = catalogSchema.enum('parameter_kind', ['number', 'range', 'option'])
export const preference = catalogSchema.enum('preference', ['higher', 'lower', 'none'])
export const visibility = catalogSchema.enum('visibility', ['public', 'internal'])
export const revisionStatus = catalogSchema.enum('revision_status', ['draft', 'in_review', 'published', 'superseded'])

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' })

// as sub-select, otherwise evaluated for every row
const me = sql`(select auth.actor_id())`
const signedIn = sql`(select auth.actor_role()) is not null`
const staff = sql`(select auth.is_staff())`

const editableByMe = sql`${staff} and author_id = ${me} and status = 'draft'`

const everyone = (name: string) => pgPolicy(name, { for: 'select', to: appRole, using: sql`true` })

export const category = catalogSchema.table(
  'category',
  {
    id: smallint().primaryKey(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    singular: text().notNull(),
    position: smallint().notNull(),
  },
  () => [everyone('category_read')],
)

export const manufacturer = catalogSchema.table(
  'manufacturer',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: text().notNull().unique(),
    name: text().notNull(),
  },
  () => [everyone('manufacturer_read')],
)

export const parameter = catalogSchema.table(
  'parameter',
  {
    id: smallint().primaryKey(),
    key: text().notNull().unique(),
    label: text().notNull(),
    kind: parameterKind().notNull(),
    unit: text().notNull().default(''),
    preference: preference().notNull().default('none'),
  },
  () => [
    // already taken in the query string
    check('parameter_key_free', sql`key not in ('kategorie', 'q', 'hersteller', 'sortierung', 'seite', 'teil')`),
    everyone('parameter_read'),
  ],
)

export const parameterOption = catalogSchema.table(
  'parameter_option',
  {
    parameterId: smallint('parameter_id')
      .notNull()
      .references(() => parameter.id),
    key: text().notNull(),
    label: text().notNull(),
    position: smallint().notNull(),
  },
  (table) => [primaryKey({ columns: [table.parameterId, table.key] }), everyone('parameter_option_read')],
)

export const categoryParameter = catalogSchema.table(
  'category_parameter',
  {
    categoryId: smallint('category_id')
      .notNull()
      .references(() => category.id),
    parameterId: smallint('parameter_id')
      .notNull()
      .references(() => parameter.id),
    position: smallint().notNull(),
    required: boolean().notNull().default(false),
    highlighted: boolean().notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.parameterId] }), everyone('category_parameter_read')],
)

export const component = catalogSchema.table(
  'component',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: text().notNull().unique(),
    partNumber: text('part_number').notNull(),
    // "PD-1550/70" = "pd 1550 70", but "PD2.5" is not "PD25"
    partNumberKey: text('part_number_key')
      .notNull()
      .generatedAlwaysAs(
        sql`upper(regexp_replace(replace(part_number, ',', '.'), '(?<!\\d)\\.|\\.(?!\\d)|[^A-Za-z0-9.]', '', 'g'))`,
      ),
    categoryId: smallint('category_id')
      .notNull()
      .references(() => category.id),
    manufacturerId: integer('manufacturer_id')
      .notNull()
      .references(() => manufacturer.id),
    visibility: visibility().notNull().default('public'),
    publishedRevisionId: integer('published_revision_id'),
    searchText: text('search_text').notNull().default(''),
    search: tsvector().notNull().default(sql`''::tsvector`),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table): PgTableExtraConfigValue[] => [
    unique('component_part_number').on(table.manufacturerId, table.partNumberKey),
    foreignKey({
      name: 'component_published_revision',
      columns: [table.publishedRevisionId, table.id],
      foreignColumns: [revision.id, revision.componentId],
    }),
    index('component_category').on(table.categoryId),
    index('component_search').using('gin', table.search),
    index('component_search_text').using('gin', table.searchText.op('gin_trgm_ops')),
    pgPolicy('component_read', {
      for: 'select',
      to: appRole,
      using: sql`${staff} or (published_revision_id is not null and (visibility = 'public' or ${signedIn}))`,
    }),
    pgPolicy('component_create', {
      for: 'insert',
      to: appRole,
      withCheck: sql`${staff} and created_by = ${me} and published_revision_id is null`,
    }),
  ],
)

export const revision = catalogSchema.table(
  'revision',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    componentId: integer('component_id').notNull(),
    number: smallint().notNull(),
    status: revisionStatus().notNull().default('draft'),
    title: text().notNull(),
    summary: text().notNull().default(''),
    changeNote: text('change_note').notNull().default(''),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id),
    reviewerId: text('reviewer_id').references(() => user.id),
    reviewComment: text('review_comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (table): PgTableExtraConfigValue[] => [
    foreignKey({ name: 'revision_component', columns: [table.componentId], foreignColumns: [component.id] }),
    unique('revision_number').on(table.componentId, table.number),
    unique('revision_of_component').on(table.id, table.componentId),
    uniqueIndex('revision_one_open').on(table.componentId).where(sql`status in ('draft', 'in_review')`),
    uniqueIndex('revision_one_published').on(table.componentId).where(sql`status = 'published'`),
    check('revision_four_eyes', sql`reviewer_id is distinct from author_id`),
    check('revision_reviewed', sql`status not in ('published', 'superseded') or reviewer_id is not null`),
    pgPolicy('revision_read', {
      for: 'select',
      to: appRole,
      using: sql`${staff} or (status = 'published' and component_id in (select id from catalog.component))`,
    }),
    pgPolicy('revision_create', {
      for: 'insert',
      to: appRole,
      withCheck: editableByMe,
    }),
    pgPolicy('revision_edit', {
      for: 'update',
      to: appRole,
      using: editableByMe,
      withCheck: editableByMe,
    }),
  ],
)

const inMyDraft = sql`revision_id in (select id from catalog.revision where ${editableByMe})`

export const revisionValue = catalogSchema.table(
  'revision_value',
  {
    revisionId: integer('revision_id')
      .notNull()
      .references(() => revision.id, { onDelete: 'cascade' }),
    parameterId: smallint('parameter_id')
      .notNull()
      .references(() => parameter.id),
    min: doublePrecision(),
    typ: doublePrecision(),
    max: doublePrecision(),
    optionKey: text('option_key'),
    condition: text(),
    // see limitsOf()
    low: doublePrecision().generatedAlwaysAs(sql`coalesce(min, typ)`),
    high: doublePrecision().generatedAlwaysAs(sql`coalesce(max, typ)`),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.parameterId] }),
    foreignKey({
      name: 'revision_value_option',
      columns: [table.parameterId, table.optionKey],
      foreignColumns: [parameterOption.parameterId, parameterOption.key],
    }),
    index('revision_value_parameter').on(table.parameterId),
    check('revision_value_filled', sql`(num_nonnulls(min, typ, max) > 0) <> (option_key is not null)`),
    check('revision_value_ordered', sql`min <= typ and typ <= max and min <= max`),
    pgPolicy('revision_value_read', {
      for: 'select',
      to: appRole,
      using: sql`${staff} or revision_id in (select published_revision_id from catalog.component)`,
    }),
    pgPolicy('revision_value_write', { for: 'insert', to: appRole, withCheck: inMyDraft }),
    pgPolicy('revision_value_clear', { for: 'delete', to: appRole, using: inMyDraft }),
  ],
)

// own table because RLS can't hide columns
export const procurement = catalogSchema.table(
  'procurement',
  {
    componentId: integer('component_id')
      .primaryKey()
      .references(() => component.id, { onDelete: 'cascade' }),
    priceCents: integer('price_cents').notNull(),
    leadTimeWeeks: smallint('lead_time_weeks').notNull(),
    note: text(),
  },
  () => [pgPolicy('procurement_read', { for: 'select', to: appRole, using: staff })],
)
