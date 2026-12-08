// AI matching endpoints (Section 9.4 "Matching").
import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './client'
import type { ItemType, Match } from '@/types/api'

export interface MatchImageInput {
  image: File
  /** The type of items to search: "found" when the user lost something, "lost" when they found something. */
  type: ItemType
  category?: string
  q?: string
  /** Demo mode: also return results below 60%, labelled "none". */
  show_all?: boolean
}

export function matchImage(input: MatchImageInput) {
  const form = new FormData()
  form.append('image', input.image)
  form.append('type', input.type)
  if (input.category) form.append('category', input.category)
  if (input.q?.trim()) form.append('q', input.q.trim())
  if (input.show_all) form.append('show_all', 'true')
  return apiFetch<Match[]>('/match/image', { method: 'POST', form })
}

export function getItemMatches(id: string) {
  return apiFetch<Match[]>(`/items/${id}/matches`)
}

/** Possible matches for one of MY items (owner only). */
export function useItemMatches(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['item', id, 'matches'],
    queryFn: () => getItemMatches(id!),
    enabled: !!id && enabled,
  })
}
