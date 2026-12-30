import type { Parameter, SpecValues } from '@/catalog/model'
import { formatNumber } from '@/catalog/units'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'

const LIMITS = ['min', 'typ', 'max'] as const

export function Datasheet({ parameters, values }: { parameters: Parameter[]; values: SpecValues }) {
  return (
    <Table className="table-fixed">
      <caption className="sr-only">Kennwerte</caption>
      <thead>
        <TableRow className="border-input">
          <TableHead className="pl-0">Kennwert</TableHead>
          {LIMITS.map((limit) => (
            <TableHead key={limit} className="w-16 px-1 text-right sm:w-20 sm:px-3">
              {limit}.
            </TableHead>
          ))}
          <TableHead className="hidden w-20 sm:table-cell">Einheit</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {parameters.map(({ key, label, unit, kind, options }) => {
          const value = values[key]
          return (
            <TableRow key={key}>
              <th scope="row" className="hyphens-auto py-2.5 pr-3 text-left font-medium">
                {label}
                {unit && (
                  <span className="whitespace-nowrap font-normal text-muted-foreground sm:hidden"> in {unit}</span>
                )}
                {value?.condition && (
                  <span className="block font-normal text-muted-foreground text-xs">{value.condition}</span>
                )}
              </th>
              {!value ? (
                <>
                  <TableCell colSpan={3} className="px-1 text-right text-muted-foreground sm:px-3">
                    Keine Angabe
                  </TableCell>
                  <TableCell className="hidden sm:table-cell" />
                </>
              ) : kind === 'option' ? (
                <>
                  <TableCell colSpan={3} className="px-1 text-right sm:px-3">
                    {options.find((option) => option.key === value.option)?.label}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell" />
                </>
              ) : (
                <>
                  {LIMITS.map((limit) => {
                    const number = value[limit]
                    return (
                      <TableCell key={limit} className="px-1 text-right sm:px-3">
                        {number !== null && formatNumber(number)}
                      </TableCell>
                    )
                  })}
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{unit}</TableCell>
                </>
              )}
            </TableRow>
          )
        })}
      </tbody>
    </Table>
  )
}
