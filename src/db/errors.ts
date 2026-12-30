export type RuleViolation =
  'conflict' | 'incomplete' | 'forbidden' | 'own_revision' | 'already_open' | 'duplicate_part_number'

export class RuleError extends Error {
  constructor(readonly violation: RuleViolation) {
    super(violation)
  }
}

const BY_CODE: Record<string, RuleViolation> = {
  // see 0003_permissions.sql
  KK001: 'conflict',
  KK002: 'incomplete',
  KK003: 'forbidden',
  KK004: 'own_revision',
  // also raised by RLS
  '42501': 'forbidden',
}

const BY_CONSTRAINT: Record<string, RuleViolation> = {
  revision_one_open: 'already_open',
  revision_number: 'already_open',
  component_part_number: 'duplicate_part_number',
  component_slug_unique: 'duplicate_part_number',
}

export function ruleViolation(error: unknown): RuleViolation | null {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (current instanceof RuleError) return current.violation
    const { code, constraint } = current as { code?: string; constraint?: string }
    const violation = (constraint && BY_CONSTRAINT[constraint]) || (code && BY_CODE[code])
    if (violation) return violation
  }
  return null
}
