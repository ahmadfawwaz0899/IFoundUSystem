// Profile endpoints (Section 9.4 "Profile").
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './client'
import type { Profile } from '@/types/api'

export function getMe() {
  return apiFetch<Profile>('/me')
}

export function updateMe(patch: { full_name?: string; phone_whatsapp?: string }) {
  return apiFetch<Profile>('/me', { method: 'PATCH', json: patch })
}

export function uploadAvatar(file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiFetch<Profile>('/me/avatar', { method: 'POST', form })
}

export function useMe(enabled = true) {
  return useQuery({ queryKey: ['me'], queryFn: getMe, enabled, staleTime: 5 * 60 * 1000 })
}

export function useUpdateMe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateMe,
    onSuccess: (profile) => queryClient.setQueryData(['me'], profile),
  })
}

export function useUploadAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: uploadAvatar,
    onSuccess: (profile) => queryClient.setQueryData(['me'], profile),
  })
}
