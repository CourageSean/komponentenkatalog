import type { Page } from '@playwright/test'
import { expect, test } from './people'

async function attempt(page: Page, password: string) {
  await page.getByLabel('E-Mail-Adresse').fill('redaktion@example.org')
  await page.getByLabel('Passwort').fill(password)
  await page.getByRole('button', { name: 'Anmelden', exact: true }).last().click()
}

test.describe('password', () => {
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.1' } })

  test('wrong password, correct password, back to the requested page, sign out', async ({ page }) => {
    await page.goto('/redaktion')
    await attempt(page, 'falsch')
    await expect(page.getByRole('main').getByRole('alert')).toContainText('stimmt nicht')
    await expect(page.getByLabel('E-Mail-Adresse')).toHaveValue('redaktion@example.org')
    await attempt(page, 'test-passwort')
    await expect(page).toHaveURL('/redaktion')
    await expect(page.getByRole('banner')).toContainText('Lea Brandt')

    await page.getByRole('button', { name: 'Abmelden' }).click()
    await expect(page.getByRole('banner')).not.toContainText('Lea Brandt')
  })
})

test.describe('rate limit', () => {
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.2' } })

  test('429 after ten attempts', async ({ request }) => {
    const statuses = new Set<number>()
    for (let round = 0; round < 12; round++) {
      const data = { email: 'redaktion@example.org', password: `versuch-${round}` }
      statuses.add((await request.post('/api/auth/sign-in/email', { data })).status())
    }
    expect([...statuses]).toEqual([401, 429])
  })
})

test('no open redirect', async ({ page }) => {
  for (const target of ['https://example.com', '//example.com', '/\\example.com', '/\t/example.com']) {
    await page.goto(`/anmelden?weiter=${encodeURIComponent(target)}`)
    await page.getByRole('button', { name: 'Als Mira Scholz anmelden' }).click()
    await expect(page).toHaveURL('/')
    await page.getByRole('button', { name: 'Abmelden' }).click()
    await expect(page.getByRole('banner')).not.toContainText('Mira Scholz')
  }
})

test('nobody can take the name of somebody else', async ({ reader }) => {
  const response = await reader.request.post('/api/auth/update-user', {
    data: { name: 'Jonas Weber' },
    headers: { origin: 'http://localhost:3100' },
  })
  expect(response.status()).toBe(404)
})

test('no prices left in the document after signing out', async ({ editor }) => {
  await editor.goto('/?kategorie=splitter')
  await editor.getByRole('main').getByRole('row').nth(1).getByRole('link').click()
  await expect(editor.getByRole('heading', { name: 'Beschaffung' })).toBeVisible()
  await editor.getByRole('banner').getByRole('link', { name: 'Komponentenkatalog' }).click()
  await expect(editor.getByRole('heading', { name: 'Alle Komponenten' })).toBeVisible()
  await editor.getByRole('button', { name: 'Abmelden' }).click()
  await expect(editor.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toBeVisible()
  expect(await editor.content()).not.toContain('Beschaffung')
})

test('sign-up is disabled', async ({ request }) => {
  const data = { email: 'neu@example.org', password: 'lang-genug-fuer-alle', name: 'Neu', role: 'reviewer' }
  const response = await request.post('/api/auth/sign-up/email', { data })
  expect(response.ok()).toBe(false)
})
