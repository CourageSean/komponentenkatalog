import { expect, test } from 'bun:test'
import { localPath } from '@/lib/links'

test.each([
  ['/redaktion/neu', '/redaktion/neu'],
  ['/?kategorie=filter&seite=2', '/?kategorie=filter&seite=2'],
  [undefined, '/'],
  ['https://example.com', '/'],
  ['//example.com', '/'],
  ['/\\example.com', '/'],
  ['/\t/example.com', '/'],
  ['/.//example.com', '/'],
  ['/x/..//example.com', '/'],
  ['//localhost//example.com', '/'],
  ['javascript:alert(1)', '/'],
])('localPath(%p)', (path, expected) => {
  expect(localPath(path) as string).toBe(expected)
})
