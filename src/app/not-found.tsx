import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-bold text-3xl tracking-tight [font-stretch:112%]">Seite nicht gefunden</h1>
      <p className="mt-3">Vielleicht ist sie nur nach Anmeldung sichtbar.</p>
      <Button asChild className="mt-6">
        <Link href="/">Zum Katalog</Link>
      </Button>
    </div>
  )
}
