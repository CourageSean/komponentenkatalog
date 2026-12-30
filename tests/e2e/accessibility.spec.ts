import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './people'

async function expectAccessible(page: Page, area = 'html') {
  await expect(page).toHaveTitle(/./)
  const { violations } = await new AxeBuilder({ page })
    .include(area)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = violations.map(({ id, nodes }) => ({ id, where: nodes.map(({ target }) => target.join(' ')) }))
  expect(summary).toEqual([])
}

const PAGES = {
  catalogue: '/',
  'filtered list': '/?kategorie=modulatoren&wellenlaenge=C-Band&bandbreite=40&sortierung=halbwellenspannung',
  'invalid filter value': '/?kategorie=modulatoren&bandbreite=1.550',
  'no results': '/?kategorie=modulatoren&bandbreite=90&plattform=inp',
  'sign-in': '/anmelden',
}

for (const [name, path] of Object.entries(PAGES)) {
  test(name, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('main').getByRole('button').first()).toBeVisible()
    await expectAccessible(page)
  })
}

test('the keyboard focus stays in place and visible', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await page.goto('/?kategorie=modulatoren&bandbreite=50&q=lithiumniobat')
  const isBody = () => page.evaluate(() => document.activeElement === document.body)

  await page.getByRole('button', { name: 'Suchtext löschen' }).press('Enter')
  await expect(page.getByRole('combobox', { name: /Suche/ })).toBeFocused()
  await page.getByRole('button', { name: 'Alle löschen' }).press('Enter')
  await expect(page).toHaveURL('/?kategorie=modulatoren')
  await expect.poll(isBody).toBe(false)

  await page
    .getByRole('checkbox', { name: /vergleichen$/ })
    .first()
    .press('Space')
  const tray = page.getByRole('region', { name: 'Ausgewählt zum Vergleichen' })
  await expect(tray).toBeVisible()
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('Tab')
    const hidden = await page.evaluate(() => {
      const focused = document.activeElement as HTMLElement
      const tray = document.getElementById('auswahl') as HTMLElement
      return !tray.contains(focused) && focused.getBoundingClientRect().top >= tray.getBoundingClientRect().top
    })
    expect(hidden, `tab stop ${step}`).toBe(false)
  }
  await tray
    .getByRole('button', { name: /entfernen$/ })
    .first()
    .press('Enter')
  await expect(tray).toBeHidden()
  await expect.poll(isBody).toBe(false)
})

test('datasheet and comparison', async ({ page }) => {
  await page.goto('/?kategorie=photodetektoren')
  const boxes = page.getByRole('checkbox', { name: /vergleichen$/ })
  for (const index of [0, 9, 18]) await boxes.nth(index).click()
  await expect(page).toHaveURL(/(teil=[^&]+&?){3}$/)
  await expect(page).toHaveTitle('Photodetektoren | Komponentenkatalog')
  await expectAccessible(page)
  await page.getByRole('link', { name: '3 Komponenten vergleichen' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vergleich')
  await expect(page.getByRole('row', { name: /3-dB-Bandbreite/ })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('columnheader').getByRole('link').first().click()
  await expect(page.getByRole('heading', { name: 'Kennwerte' })).toBeVisible()
  await expectAccessible(page)
})

test('revisions and new part', async ({ reviewer, editor }) => {
  await reviewer.goto('/redaktion')
  await expectAccessible(reviewer)
  await reviewer.getByRole('region', { name: 'Wartet auf Ihre Freigabe' }).getByRole('link').first().click()
  await expect(reviewer.getByRole('heading', { name: 'Entscheidung' })).toBeVisible()
  await expectAccessible(reviewer)

  await editor.goto('/redaktion')
  await editor
    .getByRole('region', { name: 'Entwürfe' })
    .getByRole('row', { name: /nicht bestätigt/ })
    .getByRole('link')
    .click()
  await expect(editor.getByRole('button', { name: 'Zur Freigabe geben' })).toBeVisible()
  await expectAccessible(editor)
  await editor.getByRole('button', { name: 'Entwurf verwerfen' }).click()
  await expect(editor.getByRole('alertdialog')).toBeVisible()
  await expectAccessible(editor, '[role=alertdialog]')
  await editor.goto('/redaktion/neu')
  await expect(editor.getByLabel('Teilenummer')).toBeVisible()
  await expectAccessible(editor)
  await editor.getByLabel('Kategorie').click()
  await expect(editor.getByRole('option', { name: 'Photodetektor' })).toBeVisible()
  await expectAccessible(editor, '[role=listbox]')
})
