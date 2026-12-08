import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Camera, Loader2, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useItemsInfinite } from '@/api/items'
import { errorMessage } from '@/api/client'
import { CATEGORIES } from '@/lib/categories'
import type { ItemType } from '@/types/api'
import { ItemCard } from '@/components/items/ItemCard'
import { EmptyState, ErrorState, ItemListSkeleton } from '@/components/common/StateViews'

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [input, setInput] = useState(searchParams.get('q') ?? '')
  const [debouncedQ, setDebouncedQ] = useState(searchParams.get('q') ?? '')
  const [typeFilter, setTypeFilter] = useState<string>(searchParams.get('type') ?? 'all')
  const [categoryFilter, setCategoryFilter] = useState<string>(searchParams.get('category') ?? 'all')

  // Debounce keyword typing so we don't fire a request on every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = input.trim()
      setDebouncedQ(trimmed)
      const next = new URLSearchParams()
      if (trimmed) next.set('q', trimmed)
      if (typeFilter !== 'all') next.set('type', typeFilter)
      if (categoryFilter !== 'all') next.set('category', categoryFilter)
      setSearchParams(next, { replace: true })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [input, typeFilter, categoryFilter, setSearchParams])

  const query = useItemsInfinite({
    q: debouncedQ || undefined,
    type: typeFilter === 'all' ? undefined : (typeFilter as ItemType),
    category: categoryFilter === 'all' ? undefined : categoryFilter,
    status: 'open',
  })

  const items = query.data?.pages.flatMap((p) => p.items) ?? []
  const total = query.data?.pages[0]?.total ?? 0
  const hasFilters = Boolean(debouncedQ || typeFilter !== 'all' || categoryFilter !== 'all')

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight">Search</h1>
        <Button asChild variant="secondary" className="h-10 gap-1.5 rounded-full px-3.5 text-xs font-semibold">
          <Link to="/scan">
            <Camera className="size-4" />
            Search by photo
          </Link>
        </Button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground" />
        <Input
          type="text"
          inputMode="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search brand, colour, location…"
          aria-label="Search items by keyword"
          autoFocus
          className="h-11 rounded-xl bg-card pl-10 pr-10"
        />
        {input && (
          <button
            type="button"
            onClick={() => setInput('')}
            aria-label="Clear search"
            className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2.5">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger aria-label="Filter by type" className="h-11 w-full rounded-xl bg-card">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="found">Found only</SelectItem>
            <SelectItem value="lost">Lost only</SelectItem>
          </SelectContent>
        </Select>

        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger aria-label="Filter by category" className="h-11 w-full rounded-xl bg-card">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map((cat) => (
              <SelectItem key={cat.value} value={cat.value}>
                {cat.short}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Photo search hint banner */}
      <Link
        to="/scan"
        className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3.5 transition-colors hover:bg-primary/10"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Camera className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Have a photo of the item?</p>
            <p className="text-xs text-muted-foreground">Use AI Scan to find visual matches instantly.</p>
          </div>
        </div>
      </Link>

      {/* Results count */}
      {!query.isLoading && !query.isError && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {total} {total === 1 ? 'result' : 'results'}
            {debouncedQ ? ` for "${debouncedQ}"` : ''}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setInput('')
                setTypeFilter('all')
                setCategoryFilter('all')
              }}
              className="font-medium text-primary hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Results list */}
      {query.isLoading ? (
        <ItemListSkeleton count={4} />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Search className="size-6" />}
          title="No matching items found"
          description="Try fewer keywords, switch filters, or snap a photo to run AI visual matching."
          action={
            <Button asChild className="h-11 rounded-xl">
              <Link to="/scan">
                <Camera className="size-4" />
                Search by photo
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}

          {query.hasNextPage && (
            <Button
              variant="outline"
              onClick={() => void query.fetchNextPage()}
              disabled={query.isFetchingNextPage}
              className="h-11 w-full rounded-xl"
            >
              {query.isFetchingNextPage ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Loading more…
                </>
              ) : (
                'Load more'
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
