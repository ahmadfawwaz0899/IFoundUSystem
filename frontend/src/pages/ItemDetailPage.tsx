import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  HelpCircle,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useDeleteItem, useItem, useUpdateItem } from '@/api/items'
import { useItemMatches } from '@/api/match'
import { errorMessage } from '@/api/client'
import { categoryLabel } from '@/lib/categories'
import { formatDate, initials, timeAgo } from '@/lib/format'
import { ItemGallery } from '@/components/items/ItemGallery'
import { ItemStatusBadge, TypeBadge } from '@/components/items/TypeBadge'
import { ItemCard } from '@/components/items/ItemCard'
import { ClaimFormDialog } from '@/components/claims/ClaimFormDialog'
import { EmptyState, ErrorState, ItemListSkeleton } from '@/components/common/StateViews'

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const itemQuery = useItem(id)
  const item = itemQuery.data

  const matchesQuery = useItemMatches(id, Boolean(item?.is_mine))
  const updateItem = useUpdateItem(id ?? '')
  const deleteItem = useDeleteItem()

  const [claimOpen, setClaimOpen] = useState(false)
  const [resolveOpen, setResolveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  async function handleMarkResolved() {
    if (!item) return
    try {
      await updateItem.mutateAsync({ status: 'resolved' })
      toast.success('Item marked as resolved')
      setResolveOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function handleDelete() {
    if (!item) return
    try {
      await deleteItem.mutateAsync(item.id)
      toast.success('Post deleted')
      setDeleteOpen(false)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="size-11 rounded-full"
        >
          <ArrowLeft className="size-5" />
        </Button>
        <h1 className="truncate text-base font-semibold">Item details</h1>
      </div>

      {itemQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="aspect-4/3 w-full rounded-2xl" />
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : itemQuery.isError || !item ? (
        <ErrorState
          title="Could not load item"
          message={itemQuery.isError ? errorMessage(itemQuery.error) : 'Item not found.'}
          onRetry={() => void itemQuery.refetch()}
        />
      ) : (
        <>
          <ItemGallery images={item.images} title={item.title} />

          {/* Header & badges */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <TypeBadge type={item.type} />
              <ItemStatusBadge status={item.status} />
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {categoryLabel(item.category)}
              </span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{item.title}</h2>
            <p className="text-xs text-muted-foreground">Posted {timeAgo(item.created_at)}</p>
          </div>

          {/* Primary action CTA */}
          {!item.is_mine && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
              {item.status === 'open' ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-muted-foreground">
                    {item.type === 'found'
                      ? 'Think this belongs to you? Answer the verification question to request the finder’s contact.'
                      : 'Did you find this item? Submit a claim so the owner can verify and get in touch.'}
                  </p>
                  <Button onClick={() => setClaimOpen(true)} className="h-12 w-full rounded-xl text-base font-semibold">
                    <ShieldCheck className="size-5" />
                    {item.type === 'found' ? 'This is mine' : 'I found this'}
                  </Button>
                </div>
              ) : (
                <p className="text-center text-sm font-medium text-muted-foreground">
                  This item is already {item.status} and is no longer open for new claims.
                </p>
              )}
            </div>
          )}

          {/* Owner controls */}
          {item.is_mine && (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="h-11 flex-1 rounded-xl">
                <Link to={`/items/${item.id}/edit`}>
                  <Edit3 className="size-4" />
                  Edit
                </Link>
              </Button>
              {item.status !== 'resolved' && (
                <Button
                  variant="secondary"
                  onClick={() => setResolveOpen(true)}
                  className="h-11 flex-1 rounded-xl"
                >
                  <CheckCircle2 className="size-4" />
                  Mark resolved
                </Button>
              )}
              <Button
                variant="destructive"
                size="icon"
                aria-label="Delete item"
                onClick={() => setDeleteOpen(true)}
                className="size-11 shrink-0 rounded-xl"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          )}

          {/* Details card */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Description
              </h3>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-foreground">
                {item.description}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 text-sm sm:grid-cols-2">
              <DetailRow
                icon={<MapPin className="size-4 text-primary" />}
                label={item.type === 'found' ? 'Found at' : 'Lost near'}
                value={item.location_name}
              />
              <DetailRow
                icon={<Calendar className="size-4 text-primary" />}
                label={item.type === 'found' ? 'Date found' : 'Date lost'}
                value={formatDate(item.event_date)}
              />
              {(item.brand || item.model) && (
                <DetailRow
                  icon={<Tag className="size-4 text-primary" />}
                  label="Brand / Model"
                  value={[item.brand, item.model].filter(Boolean).join(' · ')}
                />
              )}
              {item.color && (
                <DetailRow
                  icon={<Tag className="size-4 text-primary" />}
                  label="Colour"
                  value={item.color}
                />
              )}
            </div>

            {item.verification_question && (
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <HelpCircle className="size-3.5 text-primary" />
                  Verification question
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{item.verification_question}</p>
              </div>
            )}

            {/* Private details: only present when is_mine is true (Section 9.3 & 13) */}
            {item.is_mine && item.private_details && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Lock className="size-3.5" />
                  Private details (only visible to you)
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-foreground">{item.private_details}</p>
              </div>
            )}
          </div>

          {/* Poster info (name & avatar only — NEVER phone or email) */}
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5">
            <Avatar className="size-11">
              {item.owner.avatar_url && <AvatarImage src={item.owner.avatar_url} alt={item.owner.full_name} />}
              <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                {initials(item.owner.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                {item.type === 'found' ? 'Found by' : 'Reported by'}
              </p>
              <p className="truncate text-sm font-semibold text-foreground">
                {item.owner.full_name} {item.is_mine && <span className="text-xs font-normal text-primary">(You)</span>}
              </p>
            </div>
            {!item.is_mine && (
              <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                Contact hidden
              </span>
            )}
          </div>

          {/* Possible matches section for MY post (Section 7 & 9.4) */}
          {item.is_mine && (
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-base font-bold text-foreground">
                  <Sparkles className="size-4 text-primary" />
                  Possible matches
                </h3>
                <span className="text-xs text-muted-foreground">
                  {item.type === 'lost' ? 'Found items' : 'Lost items'}
                </span>
              </div>

              {matchesQuery.isLoading ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Finding matches…</p>
                  <ItemListSkeleton count={2} />
                </div>
              ) : matchesQuery.isError ? (
                <ErrorState
                  message={errorMessage(matchesQuery.error)}
                  onRetry={() => void matchesQuery.refetch()}
                />
              ) : !matchesQuery.data || matchesQuery.data.length === 0 ? (
                <EmptyState
                  icon={<Sparkles className="size-5" />}
                  title="No strong matches yet"
                  description="Check back soon as new items are posted."
                />
              ) : (
                <div className="space-y-3">
                  {matchesQuery.data.map((m) => (
                    <ItemCard key={m.item.id} item={m.item} match={m} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Claim submission modal */}
          {!item.is_mine && (
            <ClaimFormDialog item={item} open={claimOpen} onOpenChange={setClaimOpen} />
          )}

          {/* Resolve confirmation */}
          <AlertDialog open={resolveOpen} onOpenChange={setResolveOpen}>
            <AlertDialogContent className="max-w-sm rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Mark item as resolved?</AlertDialogTitle>
                <AlertDialogDescription>
                  This hides the post from the open feed and indicates the item has been returned.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => void handleMarkResolved()}
                  disabled={updateItem.isPending}
                  className="h-11 rounded-xl"
                >
                  {updateItem.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Mark resolved'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Delete confirmation */}
          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent className="max-w-sm rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this post?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes &ldquo;{item.title}&rdquo; and any claims on it. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => void handleDelete()}
                  disabled={deleteItem.isPending}
                  className="h-11 rounded-xl bg-destructive text-white hover:bg-destructive/90"
                >
                  {deleteItem.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Delete'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  )
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium text-foreground">{value}</p>
      </div>
    </div>
  )
}
