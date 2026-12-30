import { RPCHandler } from '@orpc/server/fetch'
import { router } from '@/server/api'
import { withBodyLimit } from '@/server/body-limit'

const rpc = new RPCHandler(router)

// not BodyLimitPlugin, Node.js 26 can't copy the request that Next.js passes in
export const POST = withBodyLimit(async (request) => {
  const { response } = await rpc.handle(request, { prefix: '/api/rpc' })
  return response ?? new Response(null, { status: 404 })
})
