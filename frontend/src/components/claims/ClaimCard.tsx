import { Link } from 'react-router-dom'
import { ChevronRight, ImageOff } from 'lucide-react'
import { timeAgo } from '@/lib/format'
import type { Claim } from '@/types/api'
import { ClaimStatusBadge, TypeBadge } from '@/components/items/TypeBadge'

export function ClaimCard({ claim }: { claim: Claim }) {
  const thumb = claim.item.images[0]?.url

  return (
    <Link
      to={`/claims/${claim.id}`}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-2xs transition-all hover:border-primary/40 hover:shadow-sm"
    >
      <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
        {thumb ? (
          <img src={thumb} alt={claim.item.title} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImageOff className="size-5" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <TypeBadge type={claim.item.type} />
          <ClaimStatusBadge status={claim.status} />
        </div>
        <p className="truncate text-sm font-semibold text-foreground">{claim.item.title}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {claim.is_incoming ? `From ${claim.claimer.full_name}` : `Posted by ${claim.item.owner.full_name}`} ·{' '}
          {timeAgo(claim.created_at)}
        </p>
      </div>

      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  )
}
