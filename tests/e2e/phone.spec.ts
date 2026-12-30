import { expect, test } from '@playwright/test'

test('filter panel opens and closes', async ({ page }) => {
  await page.goto('/?kategorie=laserdioden')
  const panel = page.getByRole('region', { name: 'Anforderungen' })
  await expect(panel).toBeHidden()

  await page.getByRole('button', { name: 'Anforderungen' }).click()
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: /^C-Band/ }).click()
  await expect(page).toHaveURL(/emissionswellenlaenge/)
  await expect(panel).toBeVisible()

  await panel.getByRole('button', { name: 'Schließen' }).click()
  await expect(panel).toBeHidden()
  await expect(page.getByRole('main').getByRole('status')).toContainText(/\d von/)
})
