import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import type * as React from 'react'

function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div data-slot="native-select-wrapper" className={cn('relative', className)}>
      <select
        // a form reset ignores a changed defaultValue here, remounting helps
        key={String(props.defaultValue)}
        data-slot="native-select"
        className="h-10 w-full min-w-0 cursor-pointer appearance-none rounded-md border border-input bg-background pr-9 pl-3 text-base disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm"
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export { NativeSelect }
