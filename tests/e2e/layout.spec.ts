import { expect, test } from '@playwright/test'

const PATHS = [
  '/',
  '/?kategorie=laserdioden&sortierung=schwellenstrom',
  '/?kategorie=modulatoren&extinktion=20',
  '/anmelden',
]

for (const width of [360, 768, 1024, 1280, 1536]) {
  test(`no horizontal overflow at ${width}px`, async ({ page, request }) => {
    const { items } = await (await request.get('/api/v1/komponenten?kategorie=modulatoren')).json()
    const slugs = items.slice(0, 4).map(({ slug }: { slug: string }) => slug)
    const compared = slugs.map((slug: string) => `teil=${slug}`).join('&')

    await page.setViewportSize({ width, height: 900 })
    for (const path of [...PATHS, `/komponenten/${slugs[0]}`, `/vergleich?${compared}`, `/?${compared}`]) {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('main').getByRole('link').or(page.getByLabel('Passwort')).first()).toBeAttached()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })
}
