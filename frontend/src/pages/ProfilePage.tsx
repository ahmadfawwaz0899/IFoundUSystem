import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Edit3, Loader2, LogOut, Mail, Phone, Plus, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/auth/AuthContext'
import { useMe } from '@/api/me'
import { useMyItemsInfinite } from '@/api/items'
import { useClaimsInfinite, usePendingIncomingCount } from '@/api/claims'
import { errorMessage } from '@/api/client'
import { formatPhone, initials } from '@/lib/format'
import { ItemCard } from '@/components/items/ItemCard'
import { ClaimCard } from '@/components/claims/ClaimCard'
import { EmptyState, ErrorState, ItemListSkeleton } from '@/components/common/StateViews'

export function ProfilePage() {
  const navigate = useNavigate()
  const { signOut } = useAuth()
  const [tab, setTab] = useState<'posts' | 'claims' | 'review'>('posts')

  const meQuery = useMe()
  const myItemsQuery = useMyItemsInfinite()
  const outgoingQuery = useClaimsInfinite('outgoing')
  const incomingQuery = useClaimsInfinite('incoming')
  const { data: pendingCount = 0 } = usePendingIncomingCount()

  const myItems = myItemsQuery.data?.pages.flatMap((p) => p.items) ?? []
  const outgoingClaims = outgoingQuery.data?.pages.flatMap((p) => p.items) ?? []
  const incomingClaims = incomingQuery.data?.pages.flatMap((p) => p.items) ?? []

  async function handleLogout() {
    await signOut()
    toast.success('Signed out')
    navigate('/login', { replace: true })
  }

  return (
    <div className="space-y-5">
      {/* Profile card */}
      {meQuery.isLoading ? (
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
          <Skeleton className="size-16 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-52" />
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
      ) : meQuery.isError || !meQuery.data ? (
        <ErrorState
          title="Could not load profile"
          message={meQuery.isError ? errorMessage(meQuery.error) : 'Profile unavailable.'}
          onRetry={() => void meQuery.refetch()}
        />
      ) : (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center gap-3.5">
            <Avatar className="size-16 border border-border">
              {meQuery.data.avatar_url && (
                <AvatarImage src={meQuery.data.avatar_url} alt={meQuery.data.full_name} />
              )}
              <AvatarFallback className="bg-primary/10 text-lg font-bold text-primary">
                {initials(meQuery.data.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold text-foreground">{meQuery.data.full_name}</h1>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                <Mail className="size-3.5 shrink-0" />
                <span className="truncate">{meQuery.data.email}</span>
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="size-3.5 shrink-0" />
                <span>{formatPhone(meQuery.data.phone_whatsapp)}</span>
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button asChild variant="outline" className="h-11 flex-1 rounded-xl">
              <Link to="/profile/edit">
                <Edit3 className="size-4" />
                Edit profile
              </Link>
            </Button>
            <Button
              variant="ghost"
              onClick={() => void handleLogout()}
              className="h-11 rounded-xl px-4 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="size-4" />
              Log out
            </Button>
          </div>
        </div>
      )}

      {/* Tabs: My posts / My claims / Claims to review (Section 7) */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="grid h-11 w-full grid-cols-3 rounded-xl p-1">
          <TabsTrigger value="posts" className="rounded-lg text-xs font-medium sm:text-sm">
            My posts
          </TabsTrigger>
          <TabsTrigger value="claims" className="rounded-lg text-xs font-medium sm:text-sm">
            My claims
          </TabsTrigger>
          <TabsTrigger value="review" className="gap-1.5 rounded-lg text-xs font-medium sm:text-sm">
            <span>To review</span>
            {pendingCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-white">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* My posts */}
        <TabsContent value="posts" className="mt-4 space-y-3">
          {myItemsQuery.isLoading ? (
            <ItemListSkeleton count={3} />
          ) : myItemsQuery.isError ? (
            <ErrorState message={errorMessage(myItemsQuery.error)} onRetry={() => void myItemsQuery.refetch()} />
          ) : myItems.length === 0 ? (
            <EmptyState
              title="No posts yet"
              description="Found or lost something? Post it here so AI can match it."
              action={
                <Button asChild className="h-11 rounded-xl">
                  <Link to="/items/new?type=found">
                    <Plus className="size-4" />
                    Post an item
                  </Link>
                </Button>
              }
            />
          ) : (
            <>
              {myItems.map((item) => (
                <ItemCard key={item.id} item={item} showStatus />
              ))}
              {myItemsQuery.hasNextPage && (
                <Button
                  variant="outline"
                  onClick={() => void myItemsQuery.fetchNextPage()}
                  disabled={myItemsQuery.isFetchingNextPage}
                  className="h-11 w-full rounded-xl"
                >
                  {myItemsQuery.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : 'Load more'}
                </Button>
              )}
            </>
          )}
        </TabsContent>

        {/* My claims (outgoing) */}
        <TabsContent value="claims" className="mt-4 space-y-3">
          {outgoingQuery.isLoading ? (
            <ItemListSkeleton count={3} />
          ) : outgoingQuery.isError ? (
            <ErrorState message={errorMessage(outgoingQuery.error)} onRetry={() => void outgoingQuery.refetch()} />
          ) : outgoingClaims.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="size-6" />}
              title="No claims submitted"
              description="When you claim an item you lost or found, you can track its status here."
            />
          ) : (
            <>
              {outgoingClaims.map((claim) => (
                <ClaimCard key={claim.id} claim={claim} />
              ))}
              {outgoingQuery.hasNextPage && (
                <Button
                  variant="outline"
                  onClick={() => void outgoingQuery.fetchNextPage()}
                  disabled={outgoingQuery.isFetchingNextPage}
                  className="h-11 w-full rounded-xl"
                >
                  {outgoingQuery.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : 'Load more'}
                </Button>
              )}
            </>
          )}
        </TabsContent>

        {/* Claims to review (incoming) */}
        <TabsContent value="review" className="mt-4 space-y-3">
          {incomingQuery.isLoading ? (
            <ItemListSkeleton count={3} />
          ) : incomingQuery.isError ? (
            <ErrorState message={errorMessage(incomingQuery.error)} onRetry={() => void incomingQuery.refetch()} />
          ) : incomingClaims.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="size-6" />}
              title="No claims to review"
              description="When someone submits a claim on one of your posts, it will appear here."
            />
          ) : (
            <>
              {incomingClaims.map((claim) => (
                <ClaimCard key={claim.id} claim={claim} />
              ))}
              {incomingQuery.hasNextPage && (
                <Button
                  variant="outline"
                  onClick={() => void incomingQuery.fetchNextPage()}
                  disabled={incomingQuery.isFetchingNextPage}
                  className="h-11 w-full rounded-xl"
                >
                  {incomingQuery.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : 'Load more'}
                </Button>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
