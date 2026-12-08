import { Link } from 'react-router-dom'
import { Calendar, ImageOff, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { categoryLabel } from '@/lib/categories'
import { formatDate } from '@/lib/format'
import type { Item, Match } from '@/types/api'
import { ItemStatusBadge, TypeBadge } from './TypeBadge'
import { MatchBadge, MatchBreakdownRow } from './MatchBadge'

interface ItemCardProps {
  item: Item
  match?: Match
  showStatus?: boolean
}

export function ItemCard({ item, match, showStatus = false }: ItemCardProps) {
  const thumb = item.images[0]?.url
  const isNotMatch = match?.label === 'none'

  return (
    <Link
      to={`/items/${item.id}`}
      className={cn(
        'group block rounded-2xl border border-border bg-card p-3 shadow-2xs transition-all hover:border-primary/40 hover:shadow-sm active:scale-[0.995]',
        isNotMatch && 'opacity-55 grayscale-[50%]',
      )}
    >
      {match && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <MatchBadge score={match.score} label={match.label} />
          <span className="text-[11px] font-medium text-muted-foreground">
            Score {match.score.toFixed(1)}%
          </span>
        </div>
      )}

      <div className="flex gap-3">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-muted">
          {thumb ? (
            <img
              src={thumb}
              alt={item.title}
              loading="lazy"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground">
              <ImageOff className="size-5" />
              <span className="text-[10px]">No photo</span>
            </div>
          )}
          {item.images.length > 1 && (
            <span className="absolute bottom-1 right-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              +{item.images.length - 1}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <TypeBadge type={item.type} />
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {categoryLabel(item.category, true)}
              </span>
              {showStatus && item.status !== 'open' && <ItemStatusBadge status={item.status} />}
            </div>

            <h3 className="line-clamp-1 text-base font-semibold text-foreground group-hover:text-primary">
              {item.title}
            </h3>
          </div>

          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="size-3.5 shrink-0 text-muted-foreground/80" />
              <span className="truncate">{item.location_name}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar className="size-3.5 shrink-0 text-muted-foreground/80" />
              <span>{formatDate(item.event_date)}</span>
            </p>
          </div>
        </div>
      </div>

      {match && <MatchBreakdownRow breakdown={match.breakdown} />}
    </Link>
  )
}
