import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MatchBreakdown, MatchLabel } from '@/types/api'

interface MatchBadgeProps {
  score: number
  label: MatchLabel
  className?: string
}

/**
 * Match percentage badge (Section 6):
 * - >= 80%: "Strong match" (emerald)
 * - 60–79%: "Possible match" (amber)
 * - < 60% ("none", demo mode only): "Not a match" (grey)
 */
export function MatchBadge({ score, label, className }: MatchBadgeProps) {
  const rounded = Math.round(score)
  const config: Record<MatchLabel, { text: string; classes: string }> = {
    strong: {
      text: 'Strong match',
      classes: 'bg-emerald-600 text-white',
    },
    possible: {
      text: 'Possible match',
      classes: 'bg-amber-500 text-white',
    },
    none: {
      text: 'Not a match',
      classes: 'bg-slate-200 text-slate-600',
    },
  }

  const { text, classes } = config[label]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-2xs',
        classes,
        className,
      )}
    >
      {label !== 'none' && <Sparkles className="size-3" />}
      <span>
        {rounded}% · {text}
      </span>
    </span>
  )
}

const BREAKDOWN_LABELS: [keyof MatchBreakdown, string][] = [
  ['image', 'Photo'],
  ['text', 'Text'],
  ['category', 'Category'],
  ['location', 'Location'],
  ['time', 'Date'],
]

export function MatchBreakdownRow({ breakdown }: { breakdown: MatchBreakdown }) {
  const entries = BREAKDOWN_LABELS.filter(([key]) => breakdown[key] !== null)
  if (entries.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {entries.map(([key, label]) => (
        <span
          key={key}
          className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
        >
          {label}: {Math.round(breakdown[key]!)}%
        </span>
      ))}
    </div>
  )
}
