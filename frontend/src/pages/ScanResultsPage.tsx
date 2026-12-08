import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Camera, Loader2, PackageCheck, PackageSearch, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { matchImage } from '@/api/match'
import { errorMessage } from '@/api/client'
import { useShowAllScores } from '@/lib/demoSettings'
import { getScanSession, setPrefillPhoto, setScanSession } from '@/lib/scanState'
import { ItemCard } from '@/components/items/ItemCard'
import { EmptyState, ErrorState } from '@/components/common/StateViews'

export function ScanResultsPage() {
  const navigate = useNavigate()
  const [session, setLocalSession] = useState(() => getScanSession())
  const [showAll, setShowAll] = useShowAllScores()
  const [refetching, setRefetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  if (!session) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold tracking-tight">Match results</h1>
        <EmptyState
          icon={<Camera className="size-6" />}
          title="No scan photo yet"
          description="Take or upload a photo first so our AI can find matching items."
          action={
            <Button asChild className="h-11 rounded-xl">
              <Link to="/scan">Go to Scan</Link>
            </Button>
          }
        />
      </div>
    )
  }

  async function rerunWithShowAll(nextShowAll: boolean) {
    if (!session) return
    setShowAll(nextShowAll)
    setRefetching(true)
    setFetchError(null)
    try {
      const results = await matchImage({
        image: session.file,
        type: session.searchType,
        category: session.category,
        q: session.q,
        show_all: nextShowAll,
      })
      const updated = { ...session, showAll: nextShowAll, results }
      setScanSession(updated)
      setLocalSession(updated)
    } catch (err) {
      const msg = errorMessage(err)
      setFetchError(msg)
      toast.error(msg)
    } finally {
      setRefetching(false)
    }
  }

  function handlePostWithPhoto(type: 'found' | 'lost') {
    if (!session) return
    setPrefillPhoto(session.file)
    navigate(`/items/new?type=${type}`)
  }

  const isLooking = session.userIntent === 'looking'
  const sorted = [...session.results].sort((a, b) => b.score - a.score)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/scan')}
            aria-label="Back to scan"
            className="size-11 rounded-full"
          >
            <ArrowLeft className="size-5" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Match results</h1>
            <p className="text-xs text-muted-foreground">
              Searched open {session.searchType} items · {sorted.length} shown
            </p>
          </div>
        </div>

        <Button asChild variant="outline" size="sm" className="h-9 rounded-full">
          <Link to="/scan">Scan again</Link>
        </Button>
      </div>

      {/* Scanned photo summary + Demo mode "Show all scores" switch (Section 11.6) */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex items-center gap-3">
          <img
            src={session.previewUrl}
            alt="Your scanned photo"
            className="size-16 shrink-0 rounded-xl border border-border object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {isLooking ? 'Looking for your lost item' : 'You found this item'}
            </p>
            <p className="text-xs text-muted-foreground">
              {isLooking
                ? 'Tap a match below to inspect it and submit a claim.'
                : 'Check if the owner already posted it as lost, or post it as a found item.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div>
            <Label htmlFor="results-show-all" className="text-xs font-semibold">
              Show all scores (Demo mode)
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Also display low scores below 60% as &ldquo;Not a match&rdquo;
            </p>
          </div>
          <Switch
            id="results-show-all"
            checked={showAll}
            disabled={refetching}
            onCheckedChange={(checked) => void rerunWithShowAll(checked)}
          />
        </div>
      </div>

      {/* When the user FOUND an item, always offer "Post as found item" with photo pre-filled (Section 11.4) */}
      {!isLooking && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-found/30 bg-found-soft/60 p-3.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-found-foreground">Didn&apos;t see the owner&apos;s post?</p>
            <p className="text-xs text-found-foreground/80">Post it so the real owner can find and claim it.</p>
          </div>
          <Button
            type="button"
            onClick={() => handlePostWithPhoto('found')}
            className="h-10 shrink-0 rounded-xl"
          >
            <PackageCheck className="size-4" />
            Post as found
          </Button>
        </div>
      )}

      {/* Results list */}
      {refetching ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card py-12 text-center">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Finding matches…</p>
        </div>
      ) : fetchError ? (
        <ErrorState message={fetchError} onRetry={() => void rerunWithShowAll(showAll)} />
      ) : sorted.length === 0 ? (
        isLooking ? (
          <EmptyState
            icon={<Sparkles className="size-6" />}
            title="No matches yet"
            description="No matches yet. Post it as lost so we can notify you when it's found."
            action={
              <Button
                type="button"
                onClick={() => handlePostWithPhoto('lost')}
                className="h-11 rounded-xl"
              >
                <PackageSearch className="size-4" />
                Post as lost item
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<PackageCheck className="size-6" />}
            title="No matching lost reports yet"
            description="Nobody has posted this item as lost yet. Post it as a found item with your photo pre-filled."
            action={
              <Button
                type="button"
                onClick={() => handlePostWithPhoto('found')}
                className="h-11 rounded-xl"
              >
                <PackageCheck className="size-4" />
                Post as found item
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-3">
          {sorted.map((match) => (
            <ItemCard key={match.item.id} item={match.item} match={match} />
          ))}

          {isLooking && (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 p-4 text-center">
              <p className="text-xs text-muted-foreground">None of these is your item?</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => handlePostWithPhoto('lost')}
                className="mt-2 h-11 rounded-xl"
              >
                <PackageSearch className="size-4" />
                Post it as lost
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
