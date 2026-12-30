import { expect, type Page, test } from '@playwright/test'

async function signInAtProvider(page: Page, name: string) {
  await page.goto('/anmelden?weiter=/redaktion')
  await page.getByRole('button', { name: 'Mit Institutskonto anmelden' }).click()
  await page.getByPlaceholder('Enter any login').fill(name)
  await page.getByPlaceholder('and password').fill('beliebig')
  await page.getByRole('button', { name: 'Sign-in' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
}

test('groups of the identity provider set the role', async ({ page, browser }) => {
  await signInAtProvider(page, 'ada')
  await expect(page.getByRole('banner')).toContainText('Ada Beispiel (Freigabe)')
  await expect(page).toHaveURL('/redaktion')
  await expect(page.getByRole('heading', { name: 'Wartet auf Ihre Freigabe' })).toBeVisible()

  for (const [name, account] of [
    ['kim', 'Kim Beispiel (Redaktion)'],
    ['max', 'Max Beispiel (Lesen)'],
  ] as const) {
    const other = await browser.newPage()
    await signInAtProvider(other, name)
    await expect(other.getByRole('banner')).toContainText(account)
    await other.close()
  }
})
