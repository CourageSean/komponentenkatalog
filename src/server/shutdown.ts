import { subscribe } from 'node:diagnostics_channel'
import type { ServerResponse } from 'node:http'

let closing = false

process.once('SIGTERM', () => {
  closing = true
})

// Next waits for open connections on SIGTERM, but a busy one never ends by itself
subscribe('http.server.request.start', (message) => {
  const { response } = message as { response: ServerResponse }
  if (closing) response.setHeader('Connection', 'close')
})
