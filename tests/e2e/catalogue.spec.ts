import { expect, type Page, test } from '@playwright/test'

const total = async (page: Page) =>
  Number.parseInt((await page.getByRole('main').getByRole('status').innerText()).replace('.', ''), 10)
const parts = (page: Page) =>
  page
    .getByRole('main')
    .getByRole('row')
    .filter({ has: page.getByRole('checkbox') })

test.describe('filter', () => {
  test('updates list and URL, back button undoes it', async ({ page }) => {
    await page.goto('/?kategorie=modulatoren')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Modulatoren')
    const all = await total(page)

    await page.getByRole('button', { name: /^C-Band/ }).click()
    await expect(page).toHaveURL(/wellenlaenge=C-Band/)
    await expect(page.getByLabel('Wellenlänge', { exact: true })).toHaveValue('C-Band')
    const inBand = await total(page)
    expect(inBand).toBeLessThan(all)

    await page.getByLabel('3-dB-Bandbreite').fill('0,05 THz')
    await page.getByLabel('3-dB-Bandbreite').press('Enter')
    await expect(page).toHaveURL(/bandbreite=50/)
    await expect(page.getByLabel('3-dB-Bandbreite')).toHaveValue('50')
    await expect(page.getByLabel('3-dB-Bandbreite')).toBeFocused()
    await expect.poll(() => total(page)).toBeLessThan(inBand)

    await page.goBack()
    await expect(page.getByLabel('3-dB-Bandbreite')).toHaveValue('')
    await expect.poll(() => total(page)).toBe(inBand)
  })

  test('asks what 1.550 means', async ({ page }) => {
    await page.goto('/?kategorie=laserdioden')
    const field = page.getByLabel('Emissionswellenlänge', { exact: true })
    await field.fill('1.550')
    await field.press('Enter')
    await expect(field).toHaveAccessibleDescription(/Bitte 1550 oder 1,55 schreiben/)
    await expect(page).not.toHaveURL(/emissionswellenlaenge/)

    await field.fill('1,55 µm')
    await field.press('Enter')
    await expect(field).toHaveValue('1550')
    await expect(parts(page).first()).toContainText('1550 ± 1,5')
  })

  test('facet count matches the result', async ({ page }) => {
    await page.goto('/?kategorie=photodetektoren&bandbreite=40')
    const option = page.getByRole('group', { name: 'Materialplattform' }).getByText('Germanium auf Silizium')
    const count = Number.parseInt(await option.locator('xpath=following-sibling::*').innerText(), 10)
    await option.click()
    await expect(page).toHaveURL(/plattform=gesi/)
    await expect.poll(() => total(page)).toBe(count)
  })

  test('keeps shared requirements when changing the category', async ({ page }) => {
    await page.goto('/?kategorie=modulatoren&wellenlaenge=C-Band&halbwellenspannung=3')
    await page
      .getByRole('navigation', { name: 'Kategorien' })
      .getByRole('link', { name: /Photodetektoren/ })
      .click()
    await expect(page).toHaveURL('/?kategorie=photodetektoren&wellenlaenge=C-Band')
  })

  test('offers to drop a requirement if there are no hits', async ({ page }) => {
    await page.goto('/?kategorie=modulatoren&bandbreite=90&plattform=inp')
    await expect(page.getByRole('main').getByRole('status')).toContainText('0 von')
    const obstacles = page.getByRole('region', { name: 'Mehr Treffer' })
    await obstacles.getByRole('link', { name: /Bandbreite/ }).click()
    await expect(page).toHaveURL('/?kategorie=modulatoren&plattform=inp')
    await expect(parts(page).first()).toContainText('Indiumphosphid')

    await page.goto('/?kategorie=modulatoren&bandbreite=120&wellenlaenge=L-Band')
    await page.getByRole('main').getByRole('link', { name: 'Alle Anforderungen löschen' }).click()
    await expect(page).toHaveURL('/?kategorie=modulatoren')
  })
})

test.describe('search', () => {
  test('opens a suggestion with the keyboard', async ({ page }) => {
    await page.goto('/')
    const partNumber = (await parts(page).first().getByRole('checkbox').getAttribute('aria-label'))?.split(
      ' ',
    )[0] as string
    const field = page.getByRole('combobox', { name: /Suche/ })
    await field.pressSequentially(partNumber.replaceAll('-', '').toLowerCase())
    await expect(page.getByRole('option').first()).toContainText(partNumber)
    await field.press('ArrowDown')
    await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    await field.press('Enter')
    await expect(page.getByRole('main')).toContainText(`${partNumber} von`)
  })

  test('finds elbphoton for elbfoton', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('combobox', { name: /Suche/ }).fill('Fotodiode elbfoton')
    await page.getByRole('button', { name: 'Suchen' }).click()
    await expect(page).toHaveURL(/q=Fotodiode/)
    await expect(parts(page).first()).toContainText('Elbphoton')
  })
})

test('sorting with the keyboard', async ({ page }) => {
  await page.goto('/?kategorie=modulatoren')
  const sort = page.getByRole('combobox', { name: 'Sortieren nach' })
  await expect(sort).toHaveText('Bezeichnung')
  await sort.press('Enter')
  await page.getByRole('option', { name: 'Einfügedämpfung, niedrigste zuerst' }).press('Enter')
  await expect(page).toHaveURL('/?kategorie=modulatoren&sortierung=einfuegedaempfung')
  await expect(sort).toHaveText('Einfügedämpfung, niedrigste zuerst')
  await expect(sort).toBeFocused()

  await sort.click()
  await page.getByRole('option', { name: 'Bezeichnung' }).click()
  await expect(page).toHaveURL('/?kategorie=modulatoren')
})

test.describe('comparison', () => {
  test('marks the best guaranteed value', async ({ page }) => {
    await page.goto('/?kategorie=modulatoren&sortierung=einfuegedaempfung')
    const boxes = page.getByRole('checkbox', { name: /vergleichen$/ })
    await boxes.nth(0).click()
    await expect(page.getByRole('region', { name: 'Ausgewählt zum Vergleichen' })).toContainText('Noch eine')
    await boxes.nth(20).click()
    await page.getByRole('link', { name: '2 Komponenten vergleichen' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vergleich')
    const loss = page.getByRole('row', { name: /Einfügedämpfung/ })
    await expect(loss.getByRole('cell').first()).toContainText('(bester garantierter Wert)')
    await expect(loss.getByRole('cell').last()).not.toContainText('(bester garantierter Wert)')

    await page.getByRole('link', { name: /Nur Unterschiede/ }).click()
    await expect(page.getByRole('link', { name: /Nur Unterschiede/ })).toHaveAttribute('aria-current', 'true')
  })

  test('is limited to four parts', async ({ page }) => {
    await page.goto('/?kategorie=splitter')
    const boxes = page.getByRole('checkbox', { name: /vergleichen$/ })
    for (const index of [0, 1, 2, 3]) await boxes.nth(index).click()
    await expect(boxes.nth(4)).toBeDisabled()
    await expect(page.getByRole('link', { name: '4 Komponenten vergleichen' })).toBeVisible()
  })
})

test('alternatives include the part itself', async ({ page }) => {
  await page.goto('/?kategorie=verstaerker')
  const title = await parts(page).first().getByRole('link').innerText()
  await parts(page).first().getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
  await page.getByRole('link', { name: 'Gleichwertige suchen' }).click()
  await expect(page).toHaveURL(/verstaerkung=/)
  await expect(page.getByRole('main').getByRole('status')).toContainText(/\d von/)
  await expect(parts(page).filter({ hasText: title }).first()).toBeVisible()
})

test('visitors see no internal parts and prices', async ({ page }) => {
  await page.goto('/komponenten/gibt-es-nicht')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seite nicht gefunden')
  await page.goto('/')
  await expect(page.getByText('Intern', { exact: true })).toHaveCount(0)
  await parts(page).first().getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Kennwerte' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Beschaffung' })).toHaveCount(0)
})
