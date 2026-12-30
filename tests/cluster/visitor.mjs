import { setTimeout as sleep } from 'node:timers/promises'

const [address, seconds] = process.argv.slice(2)
const failures = []
const versions = new Set()
let count = 0

async function visit() {
  const response = await fetch(address, { signal: AbortSignal.timeout(5000) })
  const page = await response.text()
  // the number comes from the database, the rest of the page would also work without
  if (!/\d+ Treffer/.test(page)) throw new Error(`no results, status ${response.status}`)
  return /[?&]dpl=([\w-]+)/.exec(page)?.[1]
}

// the service needs a moment after the first rollout
while (!(await visit().catch(() => false))) await sleep(200)

const start = Date.now()
const elapsed = () => (Date.now() - start) / 1000
while (elapsed() < Number(seconds)) {
  count++
  try {
    versions.add(await visit())
  } catch (error) {
    failures.push(`${elapsed().toFixed(1)}s ${error.cause?.code ?? error.message}`)
  }
  await sleep(50)
}

console.info(`${count} requests, ${failures.length} failed, versions: ${[...versions].join(' ')}`)
for (const failure of failures) console.info(failure)
process.exit(failures.length > 0 ? 1 : 0)
