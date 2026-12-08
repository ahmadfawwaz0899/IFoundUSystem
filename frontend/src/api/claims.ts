// Claim endpoints (Section 9.4 "Claims").
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './client'
import { PAGE_SIZE } from './items'
import type { Claim, ClaimStatus, Contact, Paginated } from '@/types/api'

export function createClaim(itemId: string, answerText: string, proofImage?: File | null) {
  const form = new FormData()
  form.append('answer_text', answerText.trim())
  if (proofImage) form.append('proof_image', proofImage)
  return apiFetch<Claim>(`/items/${itemId}/claims`, { method: 'POST', form })
}

export function listIncomingClaims(params: { status?: ClaimStatus; page?: number; page_size?: number }) {
  return apiFetch<Paginated<Claim>>('/claims/incoming', { query: { ...params } })
}

export function listOutgoingClaims(params: { status?: ClaimStatus; page?: number; page_size?: number }) {
  return apiFetch<Paginated<Claim>>('/claims/outgoing', { query: { ...params } })
}

export function getClaim(id: string) {
  return apiFetch<Claim>(`/claims/${id}`)
}

export function reviewClaim(id: string, status: 'approved' | 'rejected') {
  return apiFetch<Claim>(`/claims/${id}`, { method: 'PATCH', json: { status } })
}

export function getClaimContact(id: string) {
  return apiFetch<Contact>(`/claims/${id}/contact`)
}

// ---------- Hooks ----------

function nextPage(last: Paginated<unknown>) {
  return last.page * last.page_size < last.total ? last.page + 1 : undefined
}

export function useClaimsInfinite(direction: 'incoming' | 'outgoing') {
  return useInfiniteQuery({
    queryKey: ['claims', direction],
    queryFn: ({ pageParam }) =>
      direction === 'incoming'
        ? listIncomingClaims({ page: pageParam, page_size: PAGE_SIZE })
        : listOutgoingClaims({ page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  })
}

/** Number of claims on my items that are waiting for my decision (for the badge). */
export function usePendingIncomingCount() {
  return useQuery({
    queryKey: ['claims', 'incoming', 'pending-count'],
    queryFn: () => listIncomingClaims({ status: 'pending', page: 1, page_size: 1 }),
    select: (data) => data.total,
  })
}

export function useClaim(id: string | undefined) {
  return useQuery({ queryKey: ['claim', id], queryFn: () => getClaim(id!), enabled: !!id })
}

/** Only call when the claim is approved; the backend returns 403 otherwise. */
export function useClaimContact(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['claim', id, 'contact'],
    queryFn: () => getClaimContact(id!),
    enabled: !!id && enabled,
    retry: false,
  })
}

export function useCreateClaim(itemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ answerText, proofImage }: { answerText: string; proofImage?: File | null }) =>
      createClaim(itemId, answerText, proofImage),
    onSuccess: (claim) => {
      queryClient.setQueryData(['claim', claim.id], claim)
      void queryClient.invalidateQueries({ queryKey: ['claims'] })
    },
  })
}

export function useReviewClaim(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: 'approved' | 'rejected') => reviewClaim(id, status),
    onSuccess: (claim) => {
      queryClient.setQueryData(['claim', id], claim)
      void queryClient.invalidateQueries({ queryKey: ['claims'] })
      // Approving changes the item status to "claimed".
      void queryClient.invalidateQueries({ queryKey: ['item', claim.item.id] })
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['my-items'] })
    },
  })
}
