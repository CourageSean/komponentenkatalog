import Link from 'next/link'
import { Suspense } from 'react'
import { isStaff } from '@/catalog/model'
import { SignOut } from '@/components/sign-out'
import { Button } from '@/components/ui/button'
import { getActor } from '@/server/actor'
import { findOpenRevisions } from '@/server/catalog'

const ROLES = { reader: 'Lesen', editor: 'Redaktion', reviewer: 'Freigabe' } as const

export function SiteHeader() {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 border-b px-4 py-2 lg:px-6">
      <Link href="/" className="font-bold text-lg tracking-tight [font-stretch:112%]">
        Komponentenkatalog
      </Link>
      <Suspense>
        <Account />
      </Suspense>
    </header>
  )
}

async function Account() {
  const actor = await getActor()
  if (!actor) {
    return (
      <Button asChild variant="outline" size="sm" className="ml-auto">
        <Link href="/anmelden">Anmelden</Link>
      </Button>
    )
  }

  const revisions = actor.role === 'reviewer' ? await findOpenRevisions() : []
  const waiting = revisions.filter(({ status, author }) => status === 'in_review' && author.id !== actor.id).length
  return (
    <>
      {isStaff(actor) && (
        <nav aria-label="Bereiche">
          <Link href="/redaktion" className="flex items-center gap-2 font-medium text-primary text-sm hover:underline">
            Redaktion
            {waiting > 0 && (
              <span className="rounded-sm bg-highlight px-1.5 text-foreground">
                {waiting}
                <span className="sr-only"> warten auf Ihre Freigabe</span>
              </span>
            )}
          </Link>
        </nav>
      )}
      <div className="ml-auto flex items-center gap-4 text-sm">
        <span>
          {actor.name} <span className="text-muted-foreground">({ROLES[actor.role]})</span>
        </span>
        <SignOut />
      </div>
    </>
  )
}
