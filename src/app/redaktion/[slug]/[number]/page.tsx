import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import type { Actor } from '@/catalog/model'
import { type Revision, STATUS_LABELS } from '@/catalog/revision'
import { RevisionChanges } from '@/components/revision/changes'
import { DraftForm } from '@/components/revision/draft-form'
import { ReviewForm } from '@/components/revision/review-form'
import { StaffOnly } from '@/components/revision/staff-only'
import { formatDate } from '@/lib/format'
import { findRevision, getDictionary } from '@/server/catalog'

type Props = PageProps<'/redaktion/[slug]/[number]'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params
  return { title: `Revision ${number}` }
}

export default function RevisionPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
      <Suspense fallback={<div aria-hidden="true" className="h-screen" />}>
        <RevisionContent params={params} />
      </Suspense>
    </div>
  )
}

async function RevisionContent({ params }: Pick<Props, 'params'>) {
  const { slug, number } = await params
  return (
    <StaffOnly path={`/redaktion/${slug}/${number}`}>
      {(actor) => <RevisionDetails actor={actor} slug={slug} number={Number(number)} />}
    </StaffOnly>
  )
}

async function RevisionDetails({ actor, slug, number }: { actor: Actor; slug: string; number: number }) {
  if (!Number.isInteger(number) || number > 32_767) notFound()
  const [revision, { categories }] = await Promise.all([findRevision(slug, number), getDictionary()])
  if (!revision) notFound()

  const parameters = categories.find((category) => category.slug === revision.category)?.parameters ?? []
  const isMine = revision.author.id === actor.id
  const isPublic = revision.previous !== null || revision.status === 'published'
  return (
    <>
      <Link href="/redaktion" className="text-primary text-sm hover:underline">
        Redaktion
      </Link>
      <h1 className="mt-1 font-bold text-3xl tracking-tight [font-stretch:112%]">{revision.title}</h1>
      <p className="mt-1 text-muted-foreground">
        {revision.partNumber} von {revision.manufacturer}, Revision {number}
        {isPublic && (
          <Link href={`/komponenten/${slug}`} className="ml-3 text-primary underline underline-offset-4">
            Zur veröffentlichten Fassung
          </Link>
        )}
      </p>
      <Status revision={revision} actor={actor} />

      {isMine && revision.status === 'draft' ? (
        <DraftForm revision={revision} parameters={parameters} />
      ) : (
        <div className="space-y-8">
          <RevisionChanges revision={revision} parameters={parameters} />
          {revision.status === 'in_review' && actor.role === 'reviewer' && !isMine && (
            <ReviewForm slug={slug} number={number} updatedAt={revision.updatedAt} />
          )}
        </div>
      )}
    </>
  )
}

function Status({ revision, actor }: { revision: Revision; actor: Actor }) {
  const { status, author, reviewer, reviewComment, changeNote, since, decidedAt } = revision
  const isMine = author.id === actor.id
  return (
    <div role="status" className="my-6 rounded-md bg-panel px-4 py-3 text-sm">
      <p className="font-semibold">
        {STATUS_LABELS[status]}
        {(status === 'published' || status === 'superseded') &&
          reviewer &&
          decidedAt &&
          `, freigegeben von ${reviewer.name} am ${formatDate(decidedAt)}`}
      </p>
      <p>
        {author.name}, {formatDate(since)}
        {changeNote && `: ${changeNote}`}
      </p>
      {status === 'draft' && reviewComment && (
        <p className="mt-2">
          <span className="bg-highlight px-1 py-0.5">
            Zurückgegeben von {reviewer?.name}: {reviewComment}
          </span>
        </p>
      )}
      {status === 'in_review' && isMine && actor.role === 'reviewer' && <p>Freigabe nur durch eine andere Person</p>}
    </div>
  )
}
