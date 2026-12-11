import { MODE_LABEL } from '@/components/shared/inputs/PaymentSplitEditor'
import {
  dmy,
  printCell as cell,
  printNum as num,
  PrintSheet,
  ShopHeader,
  Signature,
} from '@/components/shared/print/print'
import { Money } from '@/components/shared/values'
import { isZero } from '@/lib/format'
import type { Payment } from './api'

/** Payment receipt / voucher for the browser's print dialog. */
export function PrintableReceipt({ payment: p }: { payment: Payment }) {
  const received = p.direction === 'received'
  const mode = MODE_LABEL[p.mode as keyof typeof MODE_LABEL] ?? p.mode
  return (
    <PrintSheet label="Printable receipt">
      {p.status === 'cancelled' && (
        <p className="mb-2 border-2 border-black py-1 text-center text-base font-bold tracking-widest">
          CANCELLED
        </p>
      )}
      <ShopHeader title={received ? 'RECEIPT' : 'PAYMENT VOUCHER'} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 border-b border-black py-2">
        <dt>No</dt>
        <dd className="font-semibold">{p.doc_no}</dd>
        <dt>Date</dt>
        <dd>{dmy(p.pay_date)}</dd>
        <dt>{received ? 'Received from' : 'Paid to'}</dt>
        <dd className="font-semibold">{p.party_name}</dd>
        <dt>Amount (₹)</dt>
        <dd className="text-sm font-bold">
          <Money value={p.amount} />
        </dd>
        <dt>Mode</dt>
        <dd>
          {mode}
          {p.reference && ` · Ref ${p.reference}`}
        </dd>
        {p.cheque_no && (
          <>
            <dt>Cheque</dt>
            <dd>
              {p.cheque_no}
              {p.bank_name && `, ${p.bank_name}`}
              {p.cheque_date && `, dated ${dmy(p.cheque_date)}`}
            </dd>
          </>
        )}
        {p.notes && (
          <>
            <dt>Notes</dt>
            <dd className="whitespace-pre-line">{p.notes}</dd>
          </>
        )}
      </dl>
      {p.allocations && p.allocations.length > 0 && (
        <table className="mt-2 w-full max-w-md border-collapse">
          <thead>
            <tr className="bg-black/5">
              <th className={cn0}>Against</th>
              <th className={cn0r}>Amount ₹</th>
            </tr>
          </thead>
          <tbody>
            {p.allocations.map((a, i) => (
              <tr key={i}>
                <td className={cell}>{a.ref_no}</td>
                <td className={num}>
                  <Money value={a.amount ?? '0'} />
                </td>
              </tr>
            ))}
            {p.unallocated && !isZero(p.unallocated) && (
              <tr>
                <td className={cell}>On account</td>
                <td className={num}>
                  <Money value={p.unallocated} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      <footer className="mt-10 flex justify-between">
        <p className="self-end">{received ? "Payer's signature" : "Receiver's signature"}</p>
        <Signature />
      </footer>
    </PrintSheet>
  )
}

const cn0 = `${cell} text-left`
const cn0r = `${cell} text-right`
