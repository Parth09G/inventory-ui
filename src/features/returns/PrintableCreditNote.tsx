import {
  dmy,
  printCell as cell,
  printNum as num,
  PrintSheet,
  QrCode,
  ShopHeader,
  Signature,
} from '@/components/shared/print/print'
import { Money } from '@/components/shared/values'
import { isZero } from '@/lib/format'
import type { CreditNote } from './api'

/** Credit note for the browser's print dialog. */
export function PrintableCreditNote({ note: cn }: { note: CreditNote }) {
  const t = cn.totals
  const taxRows = t
    ? t.igst && !isZero(t.igst)
      ? [['IGST', t.igst] as const]
      : (
          [
            ['CGST', t.cgst],
            ['SGST', t.sgst],
          ] as const
        ).filter(([, v]) => v && !isZero(v))
    : []
  return (
    <PrintSheet label="Printable credit note">
      <ShopHeader title="CREDIT NOTE" />
      <section className="flex justify-between gap-4 border-b border-black py-2">
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-0.5">
          <dt>Credit note no</dt>
          <dd className="font-semibold">{cn.cn_no}</dd>
          <dt>Date</dt>
          <dd>{dmy(cn.cn_date)}</dd>
          <dt>Against bill</dt>
          <dd>{cn.bill_no}</dd>
          <dt>Customer</dt>
          <dd className="font-semibold">{cn.party_name}</dd>
          <dt>Settlement</dt>
          <dd>{cn.settlement === 'refund' ? 'Refund' : 'Credit to ledger'}</dd>
          {cn.reason && (
            <>
              <dt>Reason</dt>
              <dd>{cn.reason}</dd>
            </>
          )}
          {cn.einvoice?.irn && (
            <>
              <dt>IRN</dt>
              <dd className="break-all">{cn.einvoice.irn}</dd>
            </>
          )}
        </dl>
        {cn.einvoice?.signed_qr && <QrCode text={cn.einvoice.signed_qr} />}
      </section>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="bg-black/5">
            <th className={cell}>#</th>
            <th className={`${cell} text-left`}>Description</th>
            <th className={`${cell} text-right`}>Qty</th>
            <th className={cell}>Unit</th>
            <th className={`${cell} text-right`}>Rate</th>
            <th className={`${cell} text-right`}>Taxable</th>
          </tr>
        </thead>
        <tbody>
          {cn.lines?.map((l, i) => (
            <tr key={i}>
              <td className={`${cell} text-center`}>{i + 1}</td>
              <td className={cell}>{l.description}</td>
              <td className={num}>{l.qty}</td>
              <td className={`${cell} text-center`}>{l.unit}</td>
              <td className={num}>
                <Money value={l.rate ?? '0'} />
              </td>
              <td className={num}>
                <Money value={l.taxable_value ?? '0'} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {t && (
        <dl className="mt-2 ml-auto grid w-64 grid-cols-[1fr_auto] gap-x-4 tabular">
          <dt>Taxable value</dt>
          <dd className="text-right">
            <Money value={t.taxable_total ?? '0'} />
          </dd>
          {taxRows.map(([k, v]) => (
            <TotalRow key={k} label={k} value={v ?? '0'} />
          ))}
          <dt className="border-t border-black pt-0.5 font-bold">Total (₹)</dt>
          <dd className="border-t border-black pt-0.5 text-right font-bold">
            <Money value={t.grand_total ?? '0'} />
          </dd>
        </dl>
      )}
      {t?.amount_in_words && <p className="mt-2 font-semibold">{t.amount_in_words}</p>}
      <footer className="mt-8 flex justify-end">
        <Signature />
      </footer>
    </PrintSheet>
  )
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-right">
        <Money value={value} />
      </dd>
    </>
  )
}
