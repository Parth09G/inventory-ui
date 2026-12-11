import { useQuery } from '@tanstack/react-query'
import { Money } from '@/components/shared/values'
import {
  dmy,
  printCell as cell,
  printNum as num,
  QrCode,
  ShopHeader,
  Signature,
} from '@/components/shared/print/print'
import { settingsQuery, statesQuery } from '@/lib/api/reference'
import { dateTime, isZero } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Bill } from './bill-form'

export type CopyKind = 'original' | 'duplicate' | 'triplicate'

const copyLabels: Record<CopyKind, string> = {
  original: 'Original for recipient',
  duplicate: 'Duplicate for transporter',
  triplicate: 'Triplicate for supplier',
}

const chargeName = (k: string) =>
  k === 'labour' ? 'Labour charges' : k === 'transport' ? 'Transport charges' : 'Other charges'

/**
 * A4 invoice for the browser's print dialog. Hidden on screen; BillPage hides
 * everything else while printing. Cash bills are tax-free cash memos (no GST
 * columns or tax table); Account bills are tax invoices.
 */
export function PrintableInvoice({
  bill: b,
  copy,
  className,
}: {
  bill: Bill
  copy: CopyKind
  className?: string
}) {
  const settings = useQuery(settingsQuery())
  const states = useQuery(statesQuery())
  const s = settings.data
  const cash = b.bill_type === 'cash'
  const t = b.totals
  const pos = states.data?.find((x) => x.code === b.place_of_supply)

  return (
    <article
      aria-label="Printable invoice"
      className={cn('bg-white text-[11px] leading-snug text-black', className)}
    >
      {b.status === 'cancelled' && (
        <p className="mb-2 border-2 border-black py-1 text-center text-base font-bold tracking-widest">
          CANCELLED
        </p>
      )}
      <ShopHeader title={cash ? 'CASH MEMO' : 'TAX INVOICE'} subtitle={copyLabels[copy]} />

      <section
        className={cn(
          'grid gap-4 border-b border-black py-2',
          b.einvoice.signed_qr ? 'grid-cols-[1fr_1fr_auto]' : 'grid-cols-2',
        )}
      >
        <div>
          <p className="font-semibold">Bill to</p>
          <p className="font-semibold">{b.customer.name}</p>
          {b.customer.address && <p className="whitespace-pre-line">{b.customer.address}</p>}
          {b.customer.gstin && <p>GSTIN: {b.customer.gstin}</p>}
          {b.customer.mobile && <p>Mobile: {b.customer.mobile}</p>}
          {b.customer.site_address && <p>Site: {b.customer.site_address}</p>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3">
          <dt>Bill no</dt>
          <dd className="font-semibold">{b.bill_no ?? 'Draft'}</dd>
          <dt>Date</dt>
          <dd>{dmy(b.bill_date)}</dd>
          {!cash && (
            <>
              <dt>Place of supply</dt>
              <dd>{pos ? `${pos.code} - ${pos.name}` : b.place_of_supply}</dd>
            </>
          )}
          {b.vehicle_no && (
            <>
              <dt>Vehicle no</dt>
              <dd>{b.vehicle_no}</dd>
            </>
          )}
          {b.einvoice.irn && (
            <>
              <dt>IRN</dt>
              <dd className="break-all">{b.einvoice.irn}</dd>
              <dt>Ack no</dt>
              <dd>
                {b.einvoice.ack_no}
                {b.einvoice.ack_date && ` (${dateTime(b.einvoice.ack_date)})`}
              </dd>
            </>
          )}
        </dl>
        {b.einvoice.signed_qr && <QrCode text={b.einvoice.signed_qr} />}
      </section>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="bg-black/5">
            <th className={cell}>#</th>
            <th className={cn(cell, 'text-left')}>Description</th>
            <th className={cell}>HSN/SAC</th>
            <th className={cn(cell, 'text-right')}>Qty</th>
            <th className={cell}>Unit</th>
            <th className={cn(cell, 'text-right')}>Rate</th>
            <th className={cn(cell, 'text-right')}>Disc</th>
            {!cash && <th className={cn(cell, 'text-right')}>Taxable</th>}
            {!cash && <th className={cn(cell, 'text-right')}>GST%</th>}
            <th className={cn(cell, 'text-right')}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {b.lines.map((l) => {
            const gross = Math.round(Number(l.qty) * Number(l.rate) * 100) / 100
            const disc = cash ? gross - Number(l.line_total) : gross - Number(l.taxable_value)
            return (
              <tr key={l.id ?? l.line_no}>
                <td className={cn(cell, 'text-center')}>{l.line_no}</td>
                <td className={cell}>{l.description}</td>
                <td className={cn(cell, 'text-center')}>{l.hsn_code}</td>
                <td className={num}>{l.qty}</td>
                <td className={cn(cell, 'text-center')}>{l.unit}</td>
                <td className={num}>
                  <Money value={l.rate} />
                </td>
                <td className={num}>{disc > 0.004 ? <Money value={disc.toFixed(2)} /> : ''}</td>
                {!cash && (
                  <td className={num}>
                    <Money value={l.taxable_value} />
                  </td>
                )}
                {!cash && <td className={num}>{l.gst_rate}</td>}
                <td className={num}>
                  <Money value={l.line_total} />
                </td>
              </tr>
            )
          })}
          {b.charges?.map((c, i) => {
            const tax = Number(c.cgst ?? 0) + Number(c.sgst ?? 0) + Number(c.igst ?? 0)
            return (
              <tr key={c.id ?? `c${i}`}>
                <td className={cell} />
                <td className={cell} colSpan={6}>
                  {c.description || chargeName(c.kind ?? 'other')}
                </td>
                {!cash && (
                  <td className={num}>
                    <Money value={c.amount} />
                  </td>
                )}
                {!cash && <td className={num}>{c.gst_rate}</td>}
                <td className={num}>
                  <Money value={(Number(c.amount) + tax).toFixed(2)} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <section className="mt-2 flex items-start justify-between gap-4">
        {!cash && t.tax_by_rate && t.tax_by_rate.length > 0 ? (
          <table className="border-collapse">
            <thead>
              <tr className="bg-black/5">
                {['GST%', 'Taxable', 'CGST', 'SGST', 'IGST'].map((h) => (
                  <th key={h} className={cell}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.tax_by_rate.map((r) => (
                <tr key={r.gst_rate}>
                  <td className={num}>{r.gst_rate}</td>
                  <td className={num}>
                    <Money value={r.taxable} />
                  </td>
                  <td className={num}>
                    <Money value={r.cgst} />
                  </td>
                  <td className={num}>
                    <Money value={r.sgst} />
                  </td>
                  <td className={num}>
                    <Money value={r.igst} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <span />
        )}
        <dl className="grid min-w-56 grid-cols-[1fr_auto] gap-x-4 tabular">
          {t.bill_discount && !isZero(t.bill_discount) && (
            <>
              <dt>Bill discount</dt>
              <dd className="text-right">
                <Money value={t.bill_discount} />
              </dd>
            </>
          )}
          <dt>{cash ? 'Sub total' : 'Taxable value'}</dt>
          <dd className="text-right">
            <Money value={t.taxable_total} />
          </dd>
          {!cash &&
            (t.igst && !isZero(t.igst)
              ? [{ k: 'IGST', v: t.igst }]
              : [
                  { k: 'CGST', v: t.cgst },
                  { k: 'SGST', v: t.sgst },
                ]
            ).map(({ k, v }) => <Row key={k} label={k} value={v} />)}
          {t.round_off && !isZero(t.round_off) && <Row label="Round off" value={t.round_off} />}
          <dt className="border-t border-black pt-0.5 font-bold">Grand total (₹)</dt>
          <dd className="border-t border-black pt-0.5 text-right font-bold">
            <Money value={t.grand_total} />
          </dd>
          {t.amount_paid && !isZero(t.amount_paid) && (
            <>
              <Row label="Paid" value={t.amount_paid} />
              <dt className="font-semibold">Balance due</dt>
              <dd className="text-right font-semibold">
                <Money value={t.balance_due} />
              </dd>
            </>
          )}
        </dl>
      </section>

      {t.amount_in_words && <p className="mt-2 font-semibold">{t.amount_in_words}</p>}
      {b.notes && <p className="mt-1 whitespace-pre-line">Notes: {b.notes}</p>}

      <footer className="mt-4 grid grid-cols-2 gap-6 border-t border-black pt-2">
        <div className="grid gap-0.5">
          {s?.bank_name && (
            <p>
              Bank: {s.bank_name}
              {s.bank_account_no && ` · A/c ${s.bank_account_no}`}
              {s.bank_ifsc && ` · IFSC ${s.bank_ifsc}`}
            </p>
          )}
          {s?.upi_id && <p>UPI: {s.upi_id}</p>}
          {s?.invoice_terms && <p className="whitespace-pre-line">{s.invoice_terms}</p>}
        </div>
        <Signature />
      </footer>
    </article>
  )
}

function Row({ label, value }: { label: string; value: string | undefined | null }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-right">
        <Money value={value ?? '0'} />
      </dd>
    </>
  )
}
