'use client'

import { Button } from '@/components/ui/button'

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && 'digest' in error ? error.digest : null
  return (
    <div role="alert" className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-bold text-3xl tracking-tight [font-stretch:112%]">Die Seite konnte nicht geladen werden</h1>
      {typeof digest === 'string' && <p className="mt-3 text-muted-foreground text-sm">Fehlerkennung {digest}</p>}
      <Button className="mt-6" onClick={retry}>
        Erneut versuchen
      </Button>
    </div>
  )
}
