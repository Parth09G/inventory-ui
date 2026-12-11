import { useQuery } from '@tanstack/react-query'
import { create } from 'qrcode'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { settingsQuery } from '@/lib/api/reference'
import { cn } from '@/lib/utils'

/**
 * Browser printing (nothing is generated or stored on the server). `print(arg)`
 * mounts the printable sheet, waits for the shop settings (its header) and for
 * `ready`, then opens the print dialog once per call.
 */
export function usePrint<T = void>(ready = true) {
  const [job, setJob] = useState<{ seq: number; arg: T } | null>(null)
  const printed = useRef(0)
  const shop = useQuery({ ...settingsQuery(), enabled: job != null })
  useEffect(() => {
    if (job && job.seq > printed.current && shop.data && ready) {
      printed.current = job.seq
      window.print()
    }
  }, [job, shop.data, ready])
  return {
    /** The argument of the latest print call; null until the first one. */
    job: job && { arg: job.arg },
    print: (arg: T) => setJob((j) => ({ seq: (j?.seq ?? 0) + 1, arg })),
  }
}

/** Print-only wrapper: hidden on screen; the page around it should be `print:hidden`. */
export function PrintSheet({ label, children }: { label: string; children: ReactNode }) {
  return (
    <article
      aria-label={label}
      className="hidden bg-white text-[11px] leading-snug text-black print:block"
    >
      {children}
    </article>
  )
}

/** Shop name, address and GSTIN on the left; the document title on the right. */
export function ShopHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  const { data: s } = useQuery(settingsQuery())
  return (
    <header className="flex items-start justify-between gap-4 border-b border-black pb-2">
      <div>
        <p className="text-lg font-bold">{s?.shop_name}</p>
        {s?.address && <p className="whitespace-pre-line">{s.address}</p>}
        <p>
          {s?.phone && <>Phone: {s.phone} </>}
          {s?.email && <>· {s.email}</>}
        </p>
        {s?.gstin && <p className="font-semibold">GSTIN: {s.gstin}</p>}
      </div>
      <div className="text-right">
        <p className="text-base font-bold">{title}</p>
        {subtitle && <div className="italic">{subtitle}</div>}
      </div>
    </header>
  )
}

export function Signature({ className }: { className?: string }) {
  const { data: s } = useQuery(settingsQuery())
  return (
    <div className={cn('grid content-between justify-items-end gap-10 text-right', className)}>
      <p>For {s?.shop_name}</p>
      <p className="border-t border-black px-6 pt-0.5">Authorised signatory</p>
    </div>
  )
}

/** Table cell styles for printed documents. */
export const printCell = 'border border-ink/40 px-1.5 py-1'
export const printNum = cn(printCell, 'text-right tabular')

/** dd-mm-yyyy from an ISO date. */
export const dmy = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('-') : ''

/** A QR code drawn as SVG in the browser (synchronous, so it is ready before printing). */
export function QrCode({ text, size = 120 }: { text: string; size?: number }) {
  const m = create(text, { errorCorrectionLevel: 'M' }).modules
  let d = ''
  for (let r = 0; r < m.size; r++)
    for (let c = 0; c < m.size; c++) if (m.get(r, c)) d += `M${c} ${r}h1v1h-1z`
  return (
    <svg
      role="img"
      aria-label="QR code"
      width={size}
      height={size}
      viewBox={`-2 -2 ${m.size + 4} ${m.size + 4}`}
      shapeRendering="crispEdges"
    >
      <rect x={-2} y={-2} width={m.size + 4} height={m.size + 4} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}
