import type { Page } from '@playwright/test'
import { choose, expect, test } from './people'

async function openPart(page: Page, category: string, index: number) {
  await page.goto(`/?kategorie=${category}`)
  const row = page
    .getByRole('main')
    .getByRole('row')
    .filter({ has: page.getByRole('checkbox') })
    .nth(index)
  await row.getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Revisionen' })).toBeVisible()
  return new URL(page.url()).pathname
}

test('edit, return, resubmit, publish', async ({ page, editor, reviewer }) => {
  const part = await openPart(editor, 'photodetektoren', 3)
  await editor.getByRole('button', { name: 'Überarbeiten' }).click()
  await expect(editor).toHaveURL(/redaktion/)
  const revision = new URL(editor.url()).pathname

  await test.step('a change note is required', async () => {
    await choose(editor, 'Bauform, Auswahl', 'Chip auf Träger')
    await editor.getByLabel('3-dB-Bandbreite, typ.').fill('0,123 THz')
    await editor.getByLabel('3-dB-Bandbreite, min.').fill('120')
    await editor.getByRole('button', { name: 'Zur Freigabe geben' }).click()
    await expect(editor.getByLabel('Änderungsnotiz')).toHaveAccessibleDescription('Bitte eine Änderungsnotiz eingeben.')
    await expect(editor.getByLabel('3-dB-Bandbreite, typ.')).toHaveValue('0,123 THz')
    await expect(editor.getByLabel('Bauform, Auswahl')).toHaveText('Chip auf Träger')
  })

  await test.step('submit', async () => {
    await editor.getByLabel('Änderungsnotiz').fill('Neue Messung')
    await editor.getByRole('button', { name: 'Zur Freigabe geben' }).click()
    await expect(editor.getByRole('main')).toContainText('Wartet auf Freigabe')
    await expect(editor.getByRole('button', { name: /Freigeben/ })).toHaveCount(0)
  })

  await test.step('reviewer returns it with a comment', async () => {
    await reviewer.goto(revision)
    await expect(reviewer.getByRole('row', { name: /3-dB-Bandbreite/ })).toContainText('min. 120, typ. 123 GHz')
    await expect(reviewer.getByRole('row', { name: /Bauform/ })).toContainText('Chip auf Träger')
    await reviewer.getByRole('button', { name: 'Zurückgeben' }).click()
    const comment = reviewer.getByLabel('Grund der Rückgabe')
    await expect(comment).toHaveAccessibleDescription('Bitte einen Grund angeben.')
    await comment.fill('Bei welcher Spannung?')
    await reviewer.getByRole('button', { name: 'Zurückgeben' }).click()
    await expect(reviewer.getByRole('main')).toContainText('Zurückgegeben von Jonas Weber: Bei welcher Spannung?')
  })

  await test.step('resubmit', async () => {
    await editor.goto(revision)
    await expect(editor.getByRole('main')).toContainText('Bei welcher Spannung?')
    await editor.getByLabel('3-dB-Bandbreite, Bedingung').fill('bei −3 V')
    await editor.getByRole('button', { name: 'Zur Freigabe geben' }).click()
    await expect(editor.getByRole('main')).toContainText('Wartet auf Freigabe')
  })

  await test.step('publish', async () => {
    await page.goto(part)
    await expect(page.getByRole('row', { name: /3-dB-Bandbreite/ })).not.toContainText('bei −3 V')
    await reviewer.goto(revision)
    await reviewer.getByRole('button', { name: 'Freigeben und veröffentlichen' }).click()
    await expect(reviewer.getByRole('main')).toContainText('freigegeben von Jonas Weber')
    await page.reload()
    await expect(page.getByRole('row', { name: /3-dB-Bandbreite/ })).toContainText('bei −3 V')
  })
})

test('reviewers cannot approve their own revision', async ({ reviewer }) => {
  await reviewer.goto('/redaktion')
  const mine = reviewer.getByRole('region', { name: 'Von Ihnen eingereicht' })
  await mine.getByRole('link').first().click()
  await expect(reviewer.getByRole('main')).toContainText('Freigabe nur durch eine andere Person')
  await expect(reviewer.getByRole('button', { name: /Freigeben/ })).toHaveCount(0)
})

test('conflict between two tabs', async ({ editor }) => {
  await openPart(editor, 'splitter', 5)
  await editor.getByRole('button', { name: 'Überarbeiten' }).click()
  await expect(editor.getByLabel('Bezeichnung')).toBeVisible()

  const second = await editor.context().newPage()
  await second.goto(editor.url())
  await second.getByLabel('Bezeichnung').fill('Geändert im zweiten Tab')
  await second.getByRole('button', { name: 'Entwurf speichern' }).click()
  await expect(second.getByRole('heading', { level: 1 })).toHaveText('Geändert im zweiten Tab')
  await expect(second.getByRole('main').locator('form').getByRole('status')).toContainText('Gespeichert um')

  await editor.getByLabel('Bezeichnung').fill('Geändert im ersten Tab')
  await editor.getByRole('button', { name: 'Entwurf speichern' }).click()
  await expect(editor.getByRole('main').getByRole('alert')).toContainText('Der Stand hat sich inzwischen geändert.')
  await expect(editor.getByLabel('Bezeichnung')).toHaveValue('Geändert im ersten Tab')

  await second.close()
  await editor.reload()
  await editor.getByRole('button', { name: 'Entwurf verwerfen' }).click()
  await editor.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click()
  await expect(editor).toHaveURL('/redaktion')
})

test('new part and duplicate part number', async ({ page, editor }) => {
  await editor.goto('/redaktion/neu')
  await editor.getByRole('button', { name: 'Anlegen' }).click()
  await expect(editor.getByRole('main').getByRole('alert')).toBeVisible()
  await expect(editor.getByLabel('Kategorie')).toHaveAccessibleDescription('Bitte auswählen.')

  async function add(partNumber: string) {
    await editor.goto('/redaktion/neu')
    await choose(editor, 'Kategorie', 'Photodetektor')
    await choose(editor, 'Hersteller', 'Isarwelle')
    await editor.getByLabel('Teilenummer').fill(partNumber)
    await editor.getByLabel('Bezeichnung').fill('InGaAs-Photodiode 145 GHz')
    await editor.getByRole('button', { name: 'Anlegen' }).click()
  }
  await add('IS-PD145/A')
  await expect(editor).toHaveURL('/redaktion/isarwelle-is-pd145-a/1')
  await editor.getByRole('button', { name: 'Zur Freigabe geben' }).click()
  await expect(editor.getByLabel('Wellenlänge, min.')).toHaveAccessibleDescription('Pflichtangabe')
  await page.goto('/komponenten/isarwelle-is-pd145-a')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seite nicht gefunden')

  await add('is pd145a')
  await expect(editor.getByRole('main').getByRole('alert')).toContainText('gibt es bei diesem Hersteller schon')
  await expect(editor.getByLabel('Hersteller')).toHaveText('Isarwelle')

  await editor.getByRole('banner').getByRole('link', { name: 'Redaktion' }).click()
  await editor.getByRole('link', { name: 'Neue Komponente' }).click()
  await expect(editor.getByLabel('Teilenummer')).toHaveValue('')
  await expect(editor.getByRole('main').getByRole('alert')).toHaveCount(0)
})

test('visitors and readers cannot edit', async ({ page, reader }) => {
  await reader.goto('/redaktion')
  await expect(reader.getByRole('main')).toContainText('fehlt Ihrem Konto die Berechtigung')
  await expect(reader.getByRole('banner').getByRole('link', { name: 'Redaktion' })).toHaveCount(0)

  await page.goto('/redaktion')
  await expect(page).toHaveURL('/anmelden?weiter=%2Fredaktion')
  await page.getByRole('button', { name: 'Als Lea Brandt anmelden' }).click()
  await expect(page).toHaveURL('/redaktion')
})
