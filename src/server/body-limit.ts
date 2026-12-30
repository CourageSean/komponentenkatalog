const MAX_BODY_SIZE = 16_384

// better-auth and oRPC read the whole body into memory
export function withBodyLimit(handle: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const size = Number(request.headers.get('content-length') ?? Infinity)
    return size > MAX_BODY_SIZE ? new Response(null, { status: 413 }) : handle(request)
  }
}
