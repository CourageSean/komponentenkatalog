import 'server-only'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { type Account, betterAuth } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'
import { genericOAuth } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import type { Role } from '@/catalog/model'
import { authDatabase } from '@/db/client'
import * as schema from '@/db/schema/auth'
import { env } from '@/env'

export const OIDC_PROVIDER = 'oidc'

// groups in the identity provider
const REVIEWERS = 'katalog-freigabe'
const EDITORS = 'katalog-redaktion'

function createAuth() {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL, OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET } = env()
  return betterAuth({
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    database: drizzleAdapter(authDatabase(), { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    rateLimit: { enabled: true, storage: 'database', customRules: { '/sign-in/email': { window: 60, max: 10 } } },
    // no refresh, server components can't set cookies. A working day, because roles are read at sign-in.
    session: { expiresIn: 12 * 60 * 60, disableSessionRefresh: true },
    // names appear in the history of revisions
    disabledPaths: ['/update-user'],
    user: {
      additionalFields: {
        role: { type: ['reader', 'editor', 'reviewer'], required: true, defaultValue: 'reader', input: false },
      },
    },
    databaseHooks: {
      account: { create: { after: updateRole }, update: { after: updateRole } },
    },
    plugins: [
      ...(OIDC_ISSUER && OIDC_CLIENT_ID
        ? [
            genericOAuth({
              config: [
                {
                  providerId: OIDC_PROVIDER,
                  discoveryUrl: `${OIDC_ISSUER.replace(/\/$/, '')}/.well-known/openid-configuration`,
                  clientId: OIDC_CLIENT_ID,
                  clientSecret: OIDC_CLIENT_SECRET,
                  scopes: ['openid', 'profile', 'email', 'groups'],
                  requireIdTokenVerification: true,
                },
              ],
            }),
          ]
        : []),
      // has to be last
      nextCookies(),
    ],
  })
}

const claims = z.object({ groups: z.array(z.string()).catch([]) })

// better-auth has already verified the token
async function updateRole({ providerId, userId, idToken }: Account) {
  if (providerId !== OIDC_PROVIDER || !idToken) return
  const payload = Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString()
  const { groups } = claims.parse(JSON.parse(payload))
  // Keycloak sends paths by default
  const isIn = (group: string) => groups.includes(group) || groups.includes(`/${group}`)
  const role: Role = isIn(REVIEWERS) ? 'reviewer' : isIn(EDITORS) ? 'editor' : 'reader'
  await authDatabase().update(schema.user).set({ role }).where(eq(schema.user.id, userId))
}

let instance: ReturnType<typeof createAuth> | undefined

export function auth() {
  instance ??= createAuth()
  return instance
}
