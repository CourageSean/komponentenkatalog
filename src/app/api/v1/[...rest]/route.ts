import { OpenAPIHandler } from '@orpc/openapi/fetch'
import { router } from '@/server/api'

const rest = new OpenAPIHandler(router)

export async function GET(request: Request) {
  const { response } = await rest.handle(request, { prefix: '/api/v1' })
  return response ?? new Response(null, { status: 404 })
}
