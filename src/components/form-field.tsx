import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'

export function FormField({
  id,
  label,
  problem,
  children,
}: {
  id: string
  label: string
  problem?: string | undefined
  children: ReactNode
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-1.5">{children}</div>
      {problem && (
        <p id={describedBy(id)} className="mt-1 text-destructive text-sm">
          {problem}
        </p>
      )}
    </div>
  )
}

export const describedBy = (id: string) => `${id}-hinweis`
