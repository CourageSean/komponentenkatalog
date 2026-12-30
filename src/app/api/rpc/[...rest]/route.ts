import { BodyLimitPlugin, RPCHandler } from '@orpc/server/fetch'
import { router } from '@/server/api'

const rpc = new RPCHandler(router, { plugins: [new BodyLimitPlugin({ maxBodySize: 16_384 })] })

export async function POST(request: Request) {
  const { response } = await rpc.handle(request, { prefix: '/api/rpc' })
  return response ?? new Response(null, { status: 404 })
}
