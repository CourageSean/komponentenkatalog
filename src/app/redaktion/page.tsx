import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import type { Actor } from '@/catalog/model'
import type { OpenRevision } from '@/catalog/revision'
import { StaffOnly } from '@/components/revision/staff-only'
import { Button } from '@/components/ui/button'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'
import { formatDate } from '@/lib/format'
import { findOpenRevisions } from '@/server/catalog'

export const metadata: Metadata = { title: 'Redaktion' }

export default function EditorialPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <Suspense fallback={<div aria-hidden="true" className="h-screen" />}>
        <StaffOnly path="/redaktion">{(actor) => <OpenWork actor={actor} />}</StaffOnly>
      </Suspense>
    </div>
  )
}

async function OpenWork({ actor }: { actor: Actor }) {
  const revisions = await findOpenRevisions()
  const inReview = revisions.filter(({ status }) => status === 'in_review')
  const mine = inReview.filter(({ author }) => author.id === actor.id)
  const others = inReview.filter(({ author }) => author.id !== actor.id)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-bold text-3xl tracking-tight [font-stretch:112%]">Redaktion</h1>
        <Button asChild variant="outline">
          <Link href="/redaktion/neu">Neue Komponente</Link>
        </Button>
      </div>
      <RevisionList
        title={actor.role === 'reviewer' ? 'Wartet auf Ihre Freigabe' : 'Wartet auf Freigabe'}
        revisions={actor.role === 'reviewer' ? others : inReview}
      />
      {actor.role === 'reviewer' && mine.length > 0 && <RevisionList title="Von Ihnen eingereicht" revisions={mine} />}
      <RevisionList title="Entwürfe" revisions={revisions.filter(({ status }) => status === 'draft')} />
    </>
  )
}

function RevisionList({ title, revisions }: { title: string; revisions: OpenRevision[] }) {
  const id = title.toLowerCase().replaceAll(' ', '-')
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="font-semibold text-lg">
        {title}
      </h2>
      {revisions.length === 0 ? (
        <p className="mt-1 text-muted-foreground">Keine Einträge</p>
      ) : (
        <Table className="mt-2 table-fixed">
          <thead>
            <TableRow className="border-input">
              <TableHead className="pl-0">Komponente</TableHead>
              <TableHead>Änderung</TableHead>
              <TableHead className="hidden w-40 sm:table-cell">Von</TableHead>
              <TableHead className="hidden w-32 md:table-cell">Seit</TableHead>
            </TableRow>
          </thead>
          <tbody>
            {revisions.map(({ slug, number, title, partNumber, changeNote, author, since, reviewComment }) => (
              <TableRow key={slug}>
                <TableCell className="pl-0">
                  <Link href={`/redaktion/${slug}/${number}`} className="font-semibold text-primary hover:underline">
                    {title}
                  </Link>
                  <span className="block text-muted-foreground text-xs">
                    {partNumber}, Revision {number}
                  </span>
                </TableCell>
                <TableCell>
                  {changeNote}
                  {reviewComment && <span className="block">Zurückgegeben: {reviewComment}</span>}
                </TableCell>
                <TableCell className="hidden sm:table-cell">{author.name}</TableCell>
                <TableCell className="hidden md:table-cell">{formatDate(since)}</TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  )
}
