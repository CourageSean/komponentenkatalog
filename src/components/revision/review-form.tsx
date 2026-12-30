'use client'

import { useActionState } from 'react'
import { describedBy, FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { decideRevision } from '@/server/revision-actions'

export function ReviewForm({ slug, number, updatedAt }: { slug: string; number: number; updatedAt: string }) {
  const [state, action, isPending] = useActionState(decideRevision.bind(null, slug, number), {})
  return (
    <form action={action} className="space-y-4 border-t pt-6">
      <input type="hidden" name="updatedAt" value={updatedAt} />
      <h2 className="font-semibold text-lg">Entscheidung</h2>
      <FormField id="comment" label="Grund der Rückgabe" problem={state.problems?.comment}>
        <Textarea
          id="comment"
          name="comment"
          maxLength={2000}
          defaultValue={state.entered?.comment}
          aria-describedby={describedBy('comment')}
          aria-invalid={state.problems?.comment !== undefined}
        />
      </FormField>
      {state.message && (
        <p role="alert" className="text-destructive text-sm">
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button name="decision" value="publish" disabled={isPending}>
          Freigeben und veröffentlichen
        </Button>
        <Button name="decision" value="return" variant="outline" disabled={isPending}>
          Zurückgeben
        </Button>
      </div>
    </form>
  )
}
