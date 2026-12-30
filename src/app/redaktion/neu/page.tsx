import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { NewPartForm } from '@/components/revision/new-part-form'
import { StaffOnly } from '@/components/revision/staff-only'
import { getDictionary } from '@/server/catalog'

export const metadata: Metadata = { title: 'Neue Komponente' }

export default function NewPartPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 lg:px-6">
      <Link href="/redaktion" className="text-primary text-sm hover:underline">
        Redaktion
      </Link>
      <h1 className="mt-1 font-bold text-3xl tracking-tight [font-stretch:112%]">Neue Komponente</h1>
      <Suspense fallback={<div aria-hidden="true" className="h-96" />}>
        <StaffOnly path="/redaktion/neu">{() => <NewPart />}</StaffOnly>
      </Suspense>
    </div>
  )
}

async function NewPart() {
  const { categories, manufacturers } = await getDictionary()
  return (
    <NewPartForm
      categories={categories.map(({ slug, singular }) => ({ value: slug, label: singular }))}
      manufacturers={manufacturers.map(({ slug, name }) => ({ value: slug, label: name }))}
    />
  )
}
