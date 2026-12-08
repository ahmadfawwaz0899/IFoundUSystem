import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Camera, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe, useUpdateMe, useUploadAvatar } from '@/api/me'
import { errorMessage } from '@/api/client'
import { initials, isValidPhone, normalizePhone } from '@/lib/format'
import { compressImage, isSupportedImage } from '@/lib/images'
import { ErrorState } from '@/components/common/StateViews'

const profileSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(100, 'Max 100 characters'),
  phone_whatsapp: z
    .string()
    .trim()
    .min(1, 'WhatsApp number is required')
    .refine((raw) => isValidPhone(normalizePhone(raw)), 'Enter a valid WhatsApp number (e.g. 012-345 6789)'),
})

type ProfileValues = z.infer<typeof profileSchema>

export function EditProfilePage() {
  const navigate = useNavigate()
  const meQuery = useMe()
  const updateMe = useUpdateMe()
  const uploadAvatar = useUploadAvatar()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: '', phone_whatsapp: '' },
  })

  useEffect(() => {
    if (meQuery.data) {
      form.reset({
        full_name: meQuery.data.full_name,
        phone_whatsapp: meQuery.data.phone_whatsapp,
      })
    }
  }, [meQuery.data, form])

  const rawPhone = form.watch('phone_whatsapp')
  const normalized = rawPhone ? normalizePhone(rawPhone) : ''

  async function handleAvatarChange(file: File | undefined) {
    if (!file) return
    if (!isSupportedImage(file)) {
      toast.error('Please pick a JPG, PNG or WEBP image.')
      return
    }
    setUploadingAvatar(true)
    try {
      const compressed = await compressImage(file)
      await uploadAvatar.mutateAsync(compressed)
      toast.success('Profile photo updated!')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setUploadingAvatar(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await updateMe.mutateAsync({
        full_name: values.full_name.trim(),
        phone_whatsapp: normalizePhone(values.phone_whatsapp),
      })
      toast.success('Profile updated!')
      navigate('/profile', { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  })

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
        <h1 className="text-lg font-bold tracking-tight">Edit profile</h1>
      </div>

      {meQuery.isLoading ? (
        <Skeleton className="h-72 w-full rounded-2xl" />
      ) : meQuery.isError || !meQuery.data ? (
        <ErrorState
          message={meQuery.isError ? errorMessage(meQuery.error) : 'Could not load profile.'}
          onRetry={() => void meQuery.refetch()}
        />
      ) : (
        <div className="space-y-6 rounded-2xl border border-border bg-card p-5">
          {/* Avatar upload */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <Avatar className="size-22 border-2 border-border">
                {meQuery.data.avatar_url && (
                  <AvatarImage src={meQuery.data.avatar_url} alt={meQuery.data.full_name} />
                )}
                <AvatarFallback className="bg-primary/10 text-xl font-bold text-primary">
                  {initials(meQuery.data.full_name)}
                </AvatarFallback>
              </Avatar>
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-card hover:opacity-90"
              >
                {uploadingAvatar ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleAvatarChange(e.target.files?.[0])}
            />
            <p className="text-xs text-muted-foreground">Tap the camera icon to upload a new photo</p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-full-name">Full name</Label>
              <Input
                id="edit-full-name"
                maxLength={100}
                className="h-11 rounded-xl"
                {...form.register('full_name')}
              />
              {form.formState.errors.full_name && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.full_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-whatsapp">WhatsApp number</Label>
              <Input
                id="edit-whatsapp"
                type="tel"
                placeholder="012-345 6789"
                className="h-11 rounded-xl"
                {...form.register('phone_whatsapp')}
              />
              <p className="text-xs text-muted-foreground">
                Only shared after a claim is approved.
                {normalized && isValidPhone(normalized) && (
                  <span className="ml-1 font-medium text-foreground">Saved as +{normalized}</span>
                )}
              </p>
              {form.formState.errors.phone_whatsapp && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.phone_whatsapp.message}
                </p>
              )}
            </div>

            <Button type="submit" disabled={updateMe.isPending} className="h-11 w-full rounded-xl">
              {updateMe.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving…
                </>
              ) : (
                'Save changes'
              )}
            </Button>
          </form>
        </div>
      )}
    </div>
  )
}
