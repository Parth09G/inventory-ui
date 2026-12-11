import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { FileSpreadsheet, Printer } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { FilterBar, FilterSelect } from '@/components/shared/FilterBar'
import { DateRange } from '@/components/shared/inputs/DateRange'
import { PartyPicker } from '@/components/shared/inputs/PartyPicker'
import { PageHeader } from '@/components/shared/PageHeader'
import { dmy, printCell, PrintSheet, ShopHeader } from '@/components/shared/print/print'
import { usePrint } from '@/components/shared/print/print'
import { Pagination } from '@/components/shared/Pagination'
import { DateText, Money, Qty } from '@/components/shared/values'
import { Button } from '@/components/ui/button'
import { categoriesQuery } from '@/features/catalogue/api'
import { partyQuery } from '@/features/parties/api'
import { api, call, callWithResponse } from '@/lib/api/client'
import { problemMessage } from '@/lib/api/problem'
import { locationsQuery } from '@/lib/api/reference'
import { filenameFrom, saveBlob } from '@/lib/download'
import { compact } from '@/lib/list'
import { percent } from '@/lib/format'
import { useCan } from '@/lib/permissions'
import { REPORTS, type ReportKey } from './catalogue'

const route = getRouteApi('/_app/reports/$key')
type ColumnMeta = {
  key?: string
  label?: string
  type?: 'text' | 'money' | 'qty' | 'date' | 'percent'
}
type Row = Record<string, unknown>

function cellFor(type: ColumnMeta['type'], v: unknown) {
  if (v === null || v === undefined || v === '') return null
  const s = String(v)
  switch (type) {
    case 'money':
      return <Money value={s} />
    case 'qty':
      return <Qty value={s} />
    case 'percent':
      return <span className="tabular">{percent(s)}</span>
    case 'date':
      return <DateText value={s} />
    default:
      return s
  }
}

/** One viewer for every report, driven by the server's column metadata (D-29, ui-plan #37). */
export function ReportPage() {
  const { key } = route.useParams()
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const def = REPORTS.get(key as ReportKey)!
  const canExport = useCan('reports.export')
  const locations = useQuery(locationsQuery())
  const categories = useQuery({ ...categoriesQuery(), enabled: def.filters.includes('category') })
  const party = useQuery({ ...partyQuery(search.party_id ?? 0), enabled: !!search.party_id }).data
  const filters = compact({
    from: search.from,
    to: search.to,
    location_id: search.location_id,
    category_id: search.category_id,
    party_id: search.party_id,
  })
  const set = (patch: Partial<typeof search>) =>
    void navigate({ search: (prev) => ({ ...prev, page: undefined, ...patch }), replace: true })

  const report = useQuery({
    queryKey: ['reports', key, filters, search.page],
    queryFn: () =>
      call(
        api.GET('/reports/{key}', {
          params: {
            path: { key: key as ReportKey },
            query: { ...filters, format: 'json', page: search.page, page_size: 100 },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  })
  const data = asTable(report.data)

  // Excel comes straight back as the file and is saved by the browser; nothing is stored.
  const excel = useMutation({
    mutationFn: async () => {
      const { data: blob, response } = await callWithResponse(
        api.GET('/reports/{key}', {
          params: { path: { key: key as ReportKey }, query: { ...filters, format: 'xlsx' } },
          parseAs: 'blob',
        }),
      )
      saveBlob(blob as unknown as Blob, filenameFrom(response, `${key}.xlsx`))
    },
    onError: (e) => toast.error(problemMessage(e)),
  })

  // Print: every row (not just this page) in a print layout, then the browser's dialog.
  const [printing, setPrinting] = useState(false)
  const all = useQuery({
    queryKey: ['reports', key, filters, 'all'],
    queryFn: () => allRows(key as ReportKey, filters),
    enabled: printing,
  })
  const printer = usePrint(!!all.data)
  const printReport = () => (setPrinting(true), printer.print())

  const meta = (data?.columns ?? []) as ColumnMeta[]
  const firstMoney = meta.find((c) => c.type === 'money')?.key
  const columns: Column<Row>[] = meta.map((c, i) => ({
    id: c.key ?? String(i),
    header: c.label ?? c.key,
    align: c.type === 'money' || c.type === 'qty' || c.type === 'percent' ? 'right' : 'left',
    required: i === 0,
    cell: (row) => cellFor(c.type, row[c.key ?? '']),
    footer:
      data?.totals && c.key && c.key in data.totals
        ? cellFor(c.type, data.totals[c.key])
        : undefined,
    mobile: i === 0 ? 'title' : c.key === firstMoney ? 'value' : i <= 2 ? 'subtitle' : undefined,
  }))

  return (
    <>
      {printer.job && all.data && (
        <PrintableReport title={def.title} from={search.from} to={search.to} table={all.data} />
      )}
      <div className="grid gap-3 print:hidden">
        <PageHeader
          title={def.title}
          back={
            <Link to="/reports" className="hover:text-ink">
              Reports
            </Link>
          }
          meta={def.about}
          actions={
            canExport && (
              <>
                <Button variant="outline" disabled={excel.isPending} onClick={() => excel.mutate()}>
                  <FileSpreadsheet className="size-4" /> Excel
                </Button>
                <Button
                  variant="outline"
                  disabled={printing && all.isFetching}
                  onClick={printReport}
                >
                  <Printer className="size-4" /> Print
                </Button>
              </>
            )
          }
        />
        <FilterBar
          active={!!(search.location_id || search.category_id || search.party_id)}
          onClear={() =>
            set({ location_id: undefined, category_id: undefined, party_id: undefined })
          }
        >
          {def.filters.includes('dates') && (
            <DateRange from={search.from} to={search.to} onChange={(r) => set(r)} />
          )}
          {def.filters.includes('location') && (
            <FilterSelect
              label="Location"
              value={search.location_id ? String(search.location_id) : undefined}
              onChange={(v) => set({ location_id: v ? Number(v) : undefined })}
              options={(locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name }))}
            />
          )}
          {def.filters.includes('category') && (
            <FilterSelect
              label="Category"
              value={search.category_id ? String(search.category_id) : undefined}
              onChange={(v) => set({ category_id: v ? Number(v) : undefined })}
              options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            />
          )}
          {def.filters.includes('party') && (
            <div className="grid w-64 gap-0.5">
              <span className="text-xs font-medium text-ink-muted">Party</span>
              <PartyPicker
                aria-label="Party"
                kind={/payable|purchase|payments-made/.test(key) ? 'supplier' : 'customer'}
                selectedLabel={party?.name ?? ''}
                onSelect={(p) => set({ party_id: p.id })}
              />
            </div>
          )}
        </FilterBar>
        <DataTable
          label={def.title}
          storageKey={`report-${key}`}
          columns={columns}
          rows={data?.rows}
          rowKey={(r) => JSON.stringify(r)}
          isLoading={report.isLoading}
          error={report.error}
          onRetry={() => void report.refetch()}
          empty="No rows for these filters."
        />
        <Pagination
          meta={data?.meta}
          onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
        />
      </div>
    </>
  )
}

type Table = {
  columns?: ColumnMeta[]
  rows?: Row[]
  totals?: Row
  meta?: { page: number; page_size: number; total: number }
}

const asTable = (r: unknown): Table | undefined =>
  r && typeof r === 'object' && 'columns' in r ? (r as Table) : undefined

/** Every page of the report (200 rows a page), for printing. */
async function allRows(key: ReportKey, filters: Record<string, unknown>): Promise<Table> {
  const rows: Row[] = []
  let first: Table | undefined
  for (let page = 1; page <= 100; page++) {
    const t = asTable(
      await call(
        api.GET('/reports/{key}', {
          params: { path: { key }, query: { ...filters, format: 'json', page, page_size: 200 } },
        }),
      ),
    )
    first ??= t
    rows.push(...(t?.rows ?? []))
    if (!t?.rows?.length || rows.length >= (t.meta?.total ?? 0)) break
  }
  return { ...first, rows }
}

function printValue(type: ColumnMeta['type'], v: unknown) {
  return type === 'date' && typeof v === 'string' ? dmy(v) : cellFor(type, v)
}

function PrintableReport({
  title,
  from,
  to,
  table,
}: {
  title: string
  from?: string
  to?: string
  table: Table
}) {
  const cols = table.columns ?? []
  const right = (t: ColumnMeta['type']) => t === 'money' || t === 'qty' || t === 'percent'
  const period =
    from || to ? `${from ? dmy(from) : 'Start'} to ${to ? dmy(to) : 'today'}` : undefined
  return (
    <PrintSheet label="Printable report">
      <ShopHeader title={title.toUpperCase()} subtitle={period} />
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="bg-black/5">
            {cols.map((c, i) => (
              <th
                key={c.key ?? i}
                className={`${printCell} ${right(c.type) ? 'text-right' : 'text-left'}`}
              >
                {c.label ?? c.key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows?.map((r, ri) => (
            <tr key={ri} className="break-inside-avoid">
              {cols.map((c, i) => (
                <td
                  key={c.key ?? i}
                  className={`${printCell} ${right(c.type) ? 'text-right tabular' : ''}`}
                >
                  {printValue(c.type, r[c.key ?? ''])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {table.totals && (
          <tfoot>
            <tr className="font-bold">
              {cols.map((c, i) => (
                <td
                  key={c.key ?? i}
                  className={`${printCell} ${right(c.type) ? 'text-right tabular' : ''}`}
                >
                  {i === 0 && !(c.key && c.key in table.totals!)
                    ? 'Total'
                    : c.key && c.key in table.totals!
                      ? printValue(c.type, table.totals![c.key])
                      : null}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </PrintSheet>
  )
}
