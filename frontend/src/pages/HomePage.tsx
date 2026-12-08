import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, PackageCheck, PackageSearch, Plus, Sparkles } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useItemsInfinite } from '@/api/items'
import { errorMessage } from '@/api/client'
import { CATEGORIES } from '@/lib/categories'
import { cn } from '@/lib/utils'
import type { ItemType } from '@/types/api'
import { ItemCard } from '@/components/items/ItemCard'
import { EmptyState, ErrorState, ItemListSkeleton } from '@/components/common/StateViews'

type TabValue = 'found' | 'lost' | 'all'

export function HomePage() {
  const [tab, setTab] = useState<TabValue>('found')
  const [category, setCategory] = useState<string>('')

  const typeParam: ItemType | undefined = tab === 'all' ? undefined : tab
  const query = useItemsInfinite({
    type: typeParam,
    category: category || undefined,
    status: 'open',
  })

  const items = query.data?.pages.flatMap((p) => p.items) ?? []
  const total = query.data?.pages[0]?.total ?? 0

  return (
    <div className="space-y-4">
      {/* Top welcome / action row */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Campus Feed</h1>
          <p className="text-xs text-muted-foreground">
            {query.isLoading ? 'Loading recent posts…' : `${total} open ${tab === 'all' ? 'items' : `${tab} items`}`}
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-11 gap-1.5 rounded-full px-4 shadow-xs">
              <Plus className="size-4" />
              Post item
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 rounded-xl">
            <DropdownMenuItem asChild className="min-h-11 gap-2.5 rounded-lg">
              <Link to="/items/new?type=found">
                <PackageCheck className="size-4 text-found-foreground" />
                <span>Post a found item</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11 gap-2.5 rounded-lg">
              <Link to="/items/new?type=lost">
                <PackageSearch className="size-4 text-lost-foreground" />
                <span>Post a lost item</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Found / Lost / All Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
        <TabsList className="grid h-11 w-full grid-cols-3 rounded-xl p-1">
          <TabsTrigger value="found" className="rounded-lg text-sm font-medium">
            Found
          </TabsTrigger>
          <TabsTrigger value="lost" className="rounded-lg text-sm font-medium">
            Lost
          </TabsTrigger>
          <TabsTrigger value="all" className="rounded-lg text-sm font-medium">
            All
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Category filter chips */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5" role="group" aria-label="Filter by category">
        <FilterChip active={category === ''} onClick={() => setCategory('')}>
          All categories
        </FilterChip>
        {CATEGORIES.map((cat) => (
          <FilterChip
            key={cat.value}
            active={category === cat.value}
            onClick={() => setCategory(category === cat.value ? '' : cat.value)}
          >
            {cat.short}
          </FilterChip>
        ))}
      </div>

      {/* Items list */}
      {query.isLoading ? (
        <ItemListSkeleton count={4} />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title="No items yet"
          description={
            category
              ? 'No open items in this category right now. Try another filter or post one.'
              : 'Nothing posted here yet. Be the first to report a found or lost item.'
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {category && (
                <Button variant="outline" onClick={() => setCategory('')} className="h-11 rounded-xl">
                  Clear filter
                </Button>
              )}
              <Button asChild className="h-11 rounded-xl">
                <Link to={`/items/new?type=${tab === 'lost' ? 'lost' : 'found'}`}>
                  Post {tab === 'lost' ? 'lost' : 'found'} item
                </Link>
              </Button>
            </div>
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

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
          : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}
