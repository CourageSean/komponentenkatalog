import { changes } from '@/catalog/compare'
import { describeValue } from '@/catalog/describe'
import type { Parameter, SpecValue } from '@/catalog/model'
import type { Revision } from '@/catalog/revision'
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table'

export function RevisionChanges({ revision, parameters }: { revision: Revision; parameters: Parameter[] }) {
  const { previous } = revision
  const describe = (parameter: Parameter, value: SpecValue | null) =>
    value && [describeValue(parameter, value), value.condition].filter(Boolean).join(', ')

  const lines = [
    { label: 'Bezeichnung', before: previous?.title, after: revision.title },
    { label: 'Beschreibung', before: previous?.summary, after: revision.summary },
  ].filter(({ before, after }) => before !== after && (before || after))

  const rows = [
    ...lines,
    ...changes(parameters, previous?.values ?? {}, revision.values).map(({ parameter, before, after }) => ({
      label: parameter.label,
      before: describe(parameter, before),
      after: describe(parameter, after),
    })),
  ]

  if (rows.length === 0) return <p>Keine Änderungen</p>
  return (
    <Table className="table-fixed">
      <caption className="sr-only">Änderungen dieser Revision</caption>
      <thead>
        <TableRow className="border-input">
          <TableHead className="w-1/4 pl-0">Angabe</TableHead>
          {previous && <TableHead>Bisher</TableHead>}
          <TableHead>Neu</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {rows.map(({ label, before, after }) => (
          <TableRow key={label}>
            <th scope="row" className="py-2.5 pr-3 text-left align-top font-medium">
              {label}
            </th>
            {previous && (
              <TableCell className="text-muted-foreground">
                {before ? <del className="decoration-1">{before}</del> : 'Keine Angabe'}
              </TableCell>
            )}
            <TableCell>
              {after ? (
                <ins className="box-decoration-clone bg-highlight px-1 py-0.5 no-underline">{after}</ins>
              ) : (
                'Entfernt'
              )}
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  )
}
