import { type Browser, test as base, expect, type Page } from '@playwright/test'

const NAMES = { reader: 'Mira Scholz', editor: 'Lea Brandt', reviewer: 'Jonas Weber' }

export async function signIn(page: Page, role: keyof typeof NAMES) {
  await page.goto('/anmelden')
  await page.getByRole('button', { name: `Als ${NAMES[role]} anmelden` }).click()
  await expect(page.getByRole('banner')).toContainText(NAMES[role])
}

export async function choose(page: Page, label: string, option: string) {
  await page.getByLabel(label).click()
  await page.getByRole('option', { name: option }).click()
}

async function open(browser: Browser, role: keyof typeof NAMES) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signIn(page, role)
  return page
}

export const test = base.extend<{ reader: Page; editor: Page; reviewer: Page }>({
  reader: async ({ browser }, use) => {
    const page = await open(browser, 'reader')
    await use(page)
    await page.context().close()
  },
  editor: async ({ browser }, use) => {
    const page = await open(browser, 'editor')
    await use(page)
    await page.context().close()
  },
  reviewer: async ({ browser }, use) => {
    const page = await open(browser, 'reviewer')
    await use(page)
    await page.context().close()
  },
})

export { expect }
