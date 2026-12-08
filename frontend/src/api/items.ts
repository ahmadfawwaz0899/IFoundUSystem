// Item endpoints (Section 9.4 "Items").
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './client'
import type { Item, ItemStatus, ItemType, Paginated } from '@/types/api'

export const PAGE_SIZE = 20

export interface ItemListParams {
  type?: ItemType
  category?: string
  q?: string
  status?: ItemStatus
}

/** Fields sent when creating an item (Section 8). Optional text fields may be empty. */
export interface NewItemInput {
  type: ItemType
  title: string
  category: string
  brand?: string
  model?: string
  color?: string
  description: string
  location_name: string
  latitude?: number | null
  longitude?: number | null
  event_date: string
  verification_question?: string
  private_details?: string
  images: File[]
}

/** Editable fields for PATCH /items/{id}. Send only what changed. */
export type ItemPatch = Partial<{
  title: string
  category: string
  brand: string | null
  model: string | null
  color: string | null
  description: string
  location_name: string
  latitude: number | null
  longitude: number | null
  event_date: string
  verification_question: string | null
  private_details: string | null
  status: 'open' | 'resolved'
}>

// ---------- Plain API functions ----------

export function listItems(params: ItemListParams & { page?: number; page_size?: number }) {
  return apiFetch<Paginated<Item>>('/items', { query: { ...params } })
}

export function listMyItems(params: { type?: ItemType; status?: ItemStatus; page?: number; page_size?: number }) {
  return apiFetch<Paginated<Item>>('/me/items', { query: { ...params } })
}

export function getItem(id: string) {
  return apiFetch<Item>(`/items/${id}`)
}

export function createItem(input: NewItemInput) {
  const form = new FormData()
  const { images, ...fields } = input
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue
    const text = String(value).trim()
    if (text !== '') form.append(key, text)
  }
  for (const file of images) form.append('images', file) // repeat the field for each file
  return apiFetch<Item>('/items', { method: 'POST', form })
}

export function updateItem(id: string, patch: ItemPatch) {
  return apiFetch<Item>(`/items/${id}`, { method: 'PATCH', json: patch })
}

export function uploadItemImages(id: string, files: File[]) {
  const form = new FormData()
  for (const file of files) form.append('images', file)
  return apiFetch<Item>(`/items/${id}/images`, { method: 'POST', form })
}

export function deleteItemImage(id: string, imageId: string) {
  return apiFetch<void>(`/items/${id}/images/${imageId}`, { method: 'DELETE' })
}

export function deleteItem(id: string) {
  return apiFetch<void>(`/items/${id}`, { method: 'DELETE' })
}

// ---------- TanStack Query hooks ----------

function nextPage(last: Paginated<unknown>) {
  return last.page * last.page_size < last.total ? last.page + 1 : undefined
}

export function useItemsInfinite(params: ItemListParams) {
  return useInfiniteQuery({
    queryKey: ['items', params],
    queryFn: ({ pageParam }) => listItems({ ...params, page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  })
}

export function useMyItemsInfinite() {
  return useInfiniteQuery({
    queryKey: ['my-items'],
    queryFn: ({ pageParam }) => listMyItems({ page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  })
}

export function useItem(id: string | undefined) {
  return useQuery({
    queryKey: ['item', id],
    queryFn: () => getItem(id!),
    enabled: !!id,
  })
}

/** After any item change, refresh lists and the item itself. */
function useItemInvalidation() {
  const queryClient = useQueryClient()
  return (item?: Item) => {
    if (item) queryClient.setQueryData(['item', item.id], item)
    void queryClient.invalidateQueries({ queryKey: ['items'] })
    void queryClient.invalidateQueries({ queryKey: ['my-items'] })
  }
}

export function useCreateItem() {
  const invalidate = useItemInvalidation()
  return useMutation({ mutationFn: createItem, onSuccess: (item) => invalidate(item) })
}

export function useUpdateItem(id: string) {
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: (patch: ItemPatch) => updateItem(id, patch),
    onSuccess: (item) => invalidate(item),
  })
}

export function useUploadItemImages(id: string) {
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: (files: File[]) => uploadItemImages(id, files),
    onSuccess: (item) => invalidate(item),
  })
}

export function useDeleteItemImage(id: string) {
  const queryClient = useQueryClient()
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: (imageId: string) => deleteItemImage(id, imageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['item', id] })
      invalidate()
    },
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: deleteItem,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: ['item', id] })
      invalidate()
    },
  })
}
