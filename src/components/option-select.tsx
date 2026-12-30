'use client'

import type { ComponentProps } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Props = Pick<ComponentProps<typeof Select>, 'name' | 'required' | 'value' | 'defaultValue' | 'onValueChange'> &
  Omit<ComponentProps<typeof SelectTrigger>, 'value' | 'defaultValue'> & {
    options: { value: string; label: string }[]
    placeholder?: string
  }

export function OptionSelect({
  name,
  required,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = options.find(({ value }) => value === '')?.label,
  ...props
}: Props) {
  return (
    <Select {...{ name, required, value, defaultValue, onValueChange }}>
      <SelectTrigger {...props}>
        <SelectValue placeholder={placeholder}>{options.find((option) => option.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {options.map(({ value, label }) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
