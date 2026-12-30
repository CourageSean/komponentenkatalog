import { z } from 'zod'

const schema = z.object({
  DATABASE_APP_URL: z.url(),
  DATABASE_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  DEMO_PASSWORD: z.string().min(12).optional(),
  OIDC_ISSUER: z.url().optional(),
  OIDC_CLIENT_ID: z.string().optional(),
  OIDC_CLIENT_SECRET: z.string().optional(),
})

type Env = z.infer<typeof schema>
let parsed: Env | undefined

// lazy, next build runs without env
export function env(): Env {
  parsed ??= schema.parse(process.env)
  return parsed
}
