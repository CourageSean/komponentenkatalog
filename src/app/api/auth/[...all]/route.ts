import { auth } from '@/server/auth'
import { withBodyLimit } from '@/server/body-limit'

const handle = (request: Request) => auth().handler(request)

export const GET = handle
export const POST = withBodyLimit(handle)
