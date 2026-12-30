import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { RouterClient } from '@orpc/server'
import type { router } from '@/server/api'

export const api: RouterClient<typeof router> = createORPCClient(
  new RPCLink({ url: () => `${window.location.origin}/api/rpc` }),
)
