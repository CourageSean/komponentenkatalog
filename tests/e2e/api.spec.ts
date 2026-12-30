import { expect, test } from './people'

test('takes the same parameters as the page', async ({ page, request }) => {
  const query = 'kategorie=modulatoren&wellenlaenge=C-Band&bandbreite=40+GHz&hersteller=elbphoton&hersteller=isarwelle'
  const response = await request.get(`/api/v1/komponenten?${query}`)
  expect(response.headers()['cache-control']).toContain('no-store')
  const { total, items } = await response.json()
  expect(total).toBeGreaterThan(0)
  for (const { values, manufacturer } of items) {
    expect(values.bandbreite.min ?? values.bandbreite.typ).toBeGreaterThanOrEqual(40)
    expect(['Elbphoton', 'Isarwelle']).toContain(manufacturer)
  }
  await page.goto(`/?${query}`)
  await expect(page.getByRole('main').getByRole('status')).toContainText(`${total} von`)
})

test('400 for invalid values', async ({ request }) => {
  const response = await request.get('/api/v1/komponenten?kategorie=modulatoren&bandbreite=schnell')
  expect(response.status()).toBe(400)
  expect(await response.json()).toMatchObject({ data: { bandbreite: { input: 'schnell' } } })

  for (const query of [
    'bandbreite=50',
    'kategorie=modulator',
    'kategorie=modulatoren&badnbreite=50',
    'hersteller=elbphoton&hersteller=unbekannt',
    'kategorie=modulatoren&plattform=holz',
    'seite=0',
    'seite=abc',
    'seite=99999',
  ]) {
    expect((await request.get(`/api/v1/komponenten?${query}`)).status(), query).toBe(400)
  }
  expect((await request.get('/api/v1/komponenten?q=laser&seite=1&teil=x&hersteller=')).status()).toBe(200)
})

test('no server errors for control characters', async ({ request }) => {
  expect((await request.get('/api/v1/komponenten?q=laser%00')).status()).toBe(200)
  expect((await request.get('/api/v1/vorschlaege?text=laser%00')).status()).toBe(400)
  expect((await request.get('/api/v1/komponenten/%00')).status()).toBe(404)
  expect((await request.get('/komponenten/%00')).ok()).toBe(true)
})

test('internal parts only with a session', async ({ request, reader }) => {
  const count = async (client: typeof request) => (await (await client.get('/api/v1/komponenten')).json()).total
  expect(await count(request)).toBeLessThan(await count(reader.request))
})

test('openapi.json and 404', async ({ request }) => {
  const document = await (await request.get('/api/v1/openapi.json')).json()
  const { parameters, responses } = document.paths['/komponenten'].get
  expect(parameters.map(({ name }: { name: string }) => name)).toContain('kategorie')
  expect(Object.keys(responses)).toEqual(['200', '400'])
  expect((await request.get('/api/v1/komponenten/gibt-es-nicht')).status()).toBe(404)
})

test('413 for large bodies', async ({ request }) => {
  const data = { json: { text: 'x'.repeat(100_000) } }
  expect((await request.post('/api/rpc/components/suggest', { data })).status()).toBe(413)
  expect((await request.post('/api/auth/sign-in/email', { data })).status()).toBe(413)
})

test('security headers', async ({ request }) => {
  const headers = (await request.get('/')).headers()
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-content-type-options']).toBe('nosniff')
})
