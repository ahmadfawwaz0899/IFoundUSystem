import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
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
import { useClaim, useClaimContact, useReviewClaim } from '@/api/claims'
import { errorMessage } from '@/api/client'
import { mailtoUrl, whatsappUrl } from '@/lib/contact'
import { formatDate, initials, timeAgo } from '@/lib/format'
import { ClaimStatusBadge, TypeBadge } from '@/components/items/TypeBadge'
import { ErrorState } from '@/components/common/StateViews'

export function ClaimDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const claimQuery = useClaim(id)
  const claim = claimQuery.data

  // ONLY fetch contact when claim is approved (Section 9.4 & Section 12).
  const isApproved = claim?.status === 'approved'
  const contactQuery = useClaimContact(id, Boolean(isApproved))
  const reviewMutation = useReviewClaim(id ?? '')

  const [confirmDecision, setConfirmDecision] = useState<'approved' | 'rejected' | null>(null)

  async function handleReview(decision: 'approved' | 'rejected') {
    try {
      await reviewMutation.mutateAsync(decision)
      toast.success(
        decision === 'approved'
          ? 'Claim approved! Contact buttons are now unlocked for both of you.'
          : 'Claim rejected.',
      )
      setConfirmDecision(null)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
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
        <h1 className="text-lg font-bold tracking-tight">Claim details</h1>
      </div>

      {claimQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
      ) : claimQuery.isError || !claim ? (
        <ErrorState
          title="Could not load claim"
          message={claimQuery.isError ? errorMessage(claimQuery.error) : 'Claim not found.'}
          onRetry={() => void claimQuery.refetch()}
        />
      ) : (
        <>
          {/* Item summary */}
          <Link
            to={`/items/${claim.item.id}`}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-primary/40"
          >
            <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
              {claim.item.images[0]?.url ? (
                <img
                  src={claim.item.images[0].url}
                  alt={claim.item.title}
                  className="size-full object-cover"
                />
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
              <p className="truncate text-sm font-bold text-foreground">{claim.item.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {claim.item.location_name} · {formatDate(claim.item.event_date)}
              </p>
            </div>
          </Link>

          {/* Claimer + verification answer & proof photo */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <Avatar className="size-10">
                {claim.claimer.avatar_url && (
                  <AvatarImage src={claim.claimer.avatar_url} alt={claim.claimer.full_name} />
                )}
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {initials(claim.claimer.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {claim.is_incoming ? claim.claimer.full_name : 'Your claim'}
                </p>
                <p className="text-xs text-muted-foreground">Submitted {timeAgo(claim.created_at)}</p>
              </div>
            </div>

            {claim.item.verification_question && (
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-xs font-semibold text-muted-foreground">Verification question</p>
                <p className="mt-0.5 text-sm font-medium text-foreground">{claim.item.verification_question}</p>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {claim.is_incoming ? 'Claimer’s answer' : 'Your answer'}
              </p>
              <p className="mt-1.5 whitespace-pre-line rounded-xl border border-border bg-background p-3 text-sm text-foreground">
                {claim.answer_text}
              </p>
            </div>

            {/* If I'm the owner of a lost item reviewing a finder's claim, remind me of my private details */}
            {claim.is_incoming && claim.item.private_details && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Lock className="size-3.5" />
                  Your private details (only you can see this)
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-foreground">
                  {claim.item.private_details}
                </p>
              </div>
            )}

            {claim.proof_image_url && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Proof photo
                </p>
                <img
                  src={claim.proof_image_url}
                  alt="Proof submitted with claim"
                  className="max-h-72 w-full rounded-xl border border-border object-cover"
                />
              </div>
            )}
          </div>

          {/* Poster decision controls (only if incoming & pending) */}
          {claim.is_incoming && claim.status === 'pending' && (
            <div className="space-y-2.5 rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-semibold text-foreground">Does this answer match the item?</p>
              <p className="text-xs text-muted-foreground">
                Approving unlocks WhatsApp and email contact buttons for both of you and marks the item as
                claimed.
              </p>
              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  disabled={reviewMutation.isPending}
                  onClick={() => setConfirmDecision('rejected')}
                  className="h-12 flex-1 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <XCircle className="size-4" />
                  Reject
                </Button>
                <Button
                  type="button"
                  disabled={reviewMutation.isPending}
                  onClick={() => setConfirmDecision('approved')}
                  className="h-12 flex-1 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="size-4" />
                  Approve
                </Button>
              </div>
            </div>
          )}

          {/* Status banners for pending (claimer view) or rejected */}
          {!claim.is_incoming && claim.status === 'pending' && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <ShieldCheck className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="font-semibold">Waiting for the poster to review</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  Contact buttons will appear here automatically once your claim is approved.
                </p>
              </div>
            </div>
          )}

          {claim.status === 'rejected' && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <XCircle className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="font-semibold">This claim was rejected</p>
                <p className="mt-0.5 text-xs text-rose-800">
                  Contact details remain private.{' '}
                  {claim.reviewed_at ? `Reviewed ${timeAgo(claim.reviewed_at)}.` : ''}
                </p>
              </div>
            </div>
          )}

          {/* APPROVED CONTACT BUTTONS — ONLY shown here when claim.status === 'approved' (Section 12) */}
          {isApproved && (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="size-5 shrink-0" />
                <div>
                  <p className="text-sm font-bold">Claim approved — Contact unlocked</p>
                  <p className="text-xs text-emerald-700">
                    Reach out to arrange the handover safely in a public place.
                  </p>
                </div>
              </div>

              {contactQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full rounded-xl" />
                  <Skeleton className="h-12 w-full rounded-xl" />
                </div>
              ) : contactQuery.isError || !contactQuery.data ? (
                <ErrorState
                  title="Could not load contact details"
                  message={contactQuery.isError ? errorMessage(contactQuery.error) : 'Contact unavailable.'}
                  onRetry={() => void contactQuery.refetch()}
                />
              ) : (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-medium text-emerald-900">
                    Contacting <strong>{contactQuery.data.full_name}</strong>
                  </p>
                  <Button
                    asChild
                    className="h-12 w-full rounded-xl bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                  >
                    <a
                      href={whatsappUrl(contactQuery.data, claim.item.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="size-5" />
                      Message on WhatsApp
                      <ExternalLink className="ml-auto size-4 opacity-80" />
                    </a>
                  </Button>

                  <Button asChild variant="outline" className="h-12 w-full rounded-xl bg-white">
                    <a href={mailtoUrl(contactQuery.data, claim.item.title)}>
                      <Mail className="size-5" />
                      Send an email
                    </a>
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Approve / Reject confirmation dialog */}
          <AlertDialog
            open={confirmDecision !== null}
            onOpenChange={(open) => !open && setConfirmDecision(null)}
          >
            <AlertDialogContent className="max-w-sm rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirmDecision === 'approved' ? 'Approve this claim?' : 'Reject this claim?'}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmDecision === 'approved'
                    ? `Your WhatsApp number and email will be shared with ${claim.claimer.full_name}, and any other pending claims on this item will be rejected.`
                    : `${claim.claimer.full_name}'s claim will be marked rejected and your contact details will stay private.`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  disabled={reviewMutation.isPending}
                  onClick={() => confirmDecision && void handleReview(confirmDecision)}
                  className={
                    confirmDecision === 'approved'
                      ? 'h-11 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'h-11 rounded-xl bg-destructive text-white hover:bg-destructive/90'
                  }
                >
                  {reviewMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : confirmDecision === 'approved' ? (
                    'Approve claim'
                  ) : (
                    'Reject claim'
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  )
}
