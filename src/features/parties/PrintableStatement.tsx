import {
  dmy,
  printCell as cell,
  printNum as num,
  PrintSheet,
  ShopHeader,
} from '@/components/shared/print/print'
import { Balance, Money } from '@/components/shared/values'
import { isZero } from '@/lib/format'
import type { LedgerData, Party } from './api'

/** Statement of account (the party ledger for a period) for the browser's print dialog. */
export function PrintableStatement({
  party,
  ledger,
  from,
  to,
}: {
  party: Party
  ledger: LedgerData
  from?: string
  to?: string
}) {
  const period =
    from || to ? `${from ? dmy(from) : 'Start'} to ${to ? dmy(to) : 'today'}` : 'All entries'
  return (
    <PrintSheet label="Printable statement">
      <ShopHeader title="STATEMENT OF ACCOUNT" subtitle={period} />
      <section className="border-b border-black py-2">
        <p className="font-semibold">{party.name}</p>
        {party.billing_address && <p className="whitespace-pre-line">{party.billing_address}</p>}
        {party.gstin && <p>GSTIN: {party.gstin}</p>}
        {party.mobile && <p>Mobile: {party.mobile}</p>}
      </section>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="bg-black/5">
            <th className={cell}>Date</th>
            <th className={`${cell} text-left`}>Document</th>
            <th className={`${cell} text-left`}>Particulars</th>
            <th className={`${cell} text-right`}>Debit ₹</th>
            <th className={`${cell} text-right`}>Credit ₹</th>
            <th className={`${cell} text-right`}>Balance ₹</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={cell} colSpan={5}>
              Opening balance
            </td>
            <td className={num}>
              <Balance value={ledger.opening ?? '0'} />
            </td>
          </tr>
          {ledger.entries?.map((e) => (
            <tr key={`${e.id}-${e.date}-${e.ref_no}`}>
              <td className={`${cell} text-center whitespace-nowrap`}>{dmy(e.date)}</td>
              <td className={cell}>{e.ref_no}</td>
              <td className={cell}>{e.narration}</td>
              <td className={num}>{isZero(e.debit) ? '' : <Money value={e.debit} />}</td>
              <td className={num}>{isZero(e.credit) ? '' : <Money value={e.credit} />}</td>
              <td className={num}>
                <Balance value={e.balance} />
              </td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={cell} colSpan={5}>
              Closing balance
            </td>
            <td className={num}>
              <Balance value={ledger.closing ?? '0'} />
            </td>
          </tr>
        </tbody>
      </table>
    </PrintSheet>
  )
}
