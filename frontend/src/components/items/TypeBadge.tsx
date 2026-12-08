import { cn } from '@/lib/utils'
import type { ClaimStatus, ItemStatus, ItemType } from '@/types/api'

/** Consistent LOST (orange) and FOUND (teal) badges used across every screen. */
export function TypeBadge({ type, className }: { type: ItemType; className?: string }) {
  const isLost = type === 'lost'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide',
        isLost ? 'bg-lost-soft text-lost-foreground' : 'bg-found-soft text-found-foreground',
        className,
      )}
    >
      {isLost ? 'Lost' : 'Found'}
    </span>
  )
}

export function ItemStatusBadge({ status, className }: { status: ItemStatus; className?: string }) {
  const styles: Record<ItemStatus, string> = {
    open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    claimed: 'bg-amber-50 text-amber-800 border-amber-200',
    resolved: 'bg-slate-100 text-slate-600 border-slate-200',
  }
  const labels: Record<ItemStatus, string> = {
    open: 'Open',
    claimed: 'Claimed',
    resolved: 'Resolved',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        styles[status],
        className,
      )}
    >
      {labels[status]}
    </span>
  )
}

export function ClaimStatusBadge({ status, className }: { status: ClaimStatus; className?: string }) {
  const styles: Record<ClaimStatus, string> = {
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  }
  const labels: Record<ClaimStatus, string> = {
    pending: 'Pending review',
    approved: 'Approved',
    rejected: 'Rejected',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        styles[status],
        className,
      )}
    >
      {labels[status]}
    </span>
  )
}
