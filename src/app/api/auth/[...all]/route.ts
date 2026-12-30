import { auth } from '@/server/auth'

const MAX_BODY_SIZE = 16_384

export function GET(request: Request) {
  return auth().handler(request)
}

export async function POST(request: Request) {
  // better-auth reads the whole body into memory
  const size = Number(request.headers.get('content-length') ?? Infinity)
  return size > MAX_BODY_SIZE ? new Response(null, { status: 413 }) : auth().handler(request)
}
