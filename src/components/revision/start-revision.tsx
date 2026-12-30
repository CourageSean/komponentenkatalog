'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { startRevision } from '@/server/revision-actions'

export function StartRevision({ slug }: { slug: string }) {
  const [state, action, isPending] = useActionState(() => startRevision(slug), {})
  return (
    <form action={action} className="mt-3">
      <Button variant="outline" disabled={isPending}>
        Überarbeiten
      </Button>
      {state.message && (
        <p role="alert" className="mt-2 text-destructive">
          {state.message}
        </p>
      )}
    </form>
  )
}
