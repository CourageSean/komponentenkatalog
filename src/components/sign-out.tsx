'use client'

import { Button } from '@/components/ui/button'
import { signOut } from '@/server/session-actions'

export function SignOut() {
  async function leave() {
    await signOut()
    // not router.push: Next keeps visited pages in the document, prices included
    window.location.assign('/')
  }
  return (
    <form action={leave}>
      <Button variant="link" size="inline">
        Abmelden
      </Button>
    </form>
  )
}
