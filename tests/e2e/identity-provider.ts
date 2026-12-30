import Provider from 'oidc-provider'

export const CLIENT = { id: 'komponentenkatalog', secret: 'test-secret' }
export const ISSUER = 'http://localhost:3200'

const GROUPS: Record<string, string[]> = {
  ada: ['katalog-freigabe', 'labor'],
  kim: ['/katalog-redaktion'],
  max: ['labor'],
}

export function startIdentityProvider(applicationUrl: string) {
  const provider = new Provider(ISSUER, {
    clients: [
      {
        client_id: CLIENT.id,
        client_secret: CLIENT.secret,
        redirect_uris: [`${applicationUrl}/api/auth/callback/oidc`],
      },
    ],
    claims: { openid: ['sub'], email: ['email', 'email_verified'], profile: ['name'], groups: ['groups'] },
    conformIdTokenClaims: false,
    findAccount: (_, id) => ({
      accountId: id,
      claims: () => ({
        sub: id,
        name: `${id[0]?.toUpperCase()}${id.slice(1)} Beispiel`,
        email: `${id}@example.org`,
        email_verified: true,
        groups: GROUPS[id] ?? [],
      }),
    }),
  })
  return provider.listen(3200, 'localhost')
}
