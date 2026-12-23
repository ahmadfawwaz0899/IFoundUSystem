import { useEffect, useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATEGORIES, CATEGORY_VALUES, categoryLabel } from '@/lib/categories'
import { buildLocationName, parseLocationName } from '@/lib/campusPlaces'
import { formatDate, todayIso } from '@/lib/format'
import {
  compressImage,
  isSupportedImage,
  MAX_IMAGE_SIZE_MB,
  MAX_IMAGES_PER_ITEM,
} from '@/lib/images'
import { cn } from '@/lib/utils'
import type { Item, ItemImage, ItemType } from '@/types/api'
import { PlacePicker, type PlaceSelection } from './PlacePicker'
import { TypeBadge } from './TypeBadge'

const itemFormSchema = z
  .object({
    type: z.enum(['found', 'lost']),
    category: z.enum(CATEGORY_VALUES, { message: 'Please choose a category' }),
    title: z.string().trim().min(1, 'Title is required').max(100, 'Max 100 characters'),
    brand: z.string().trim().max(100, 'Max 100 characters').optional(),
    model: z.string().trim().max(100, 'Max 100 characters').optional(),
    color: z.string().trim().max(50, 'Max 50 characters').optional(),
    description: z.string().trim().min(1, 'Description is required').max(1000, 'Max 1000 characters'),
    location_name: z.string().trim().min(1, 'Location is required').max(200, 'Max 200 characters'),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    event_date: z
      .string()
      .min(1, 'Date is required')
      .refine((val) => val <= todayIso(), 'Date cannot be in the future'),
    verification_question: z.string().trim().max(300, 'Max 300 characters').optional(),
    private_details: z.string().trim().max(1000, 'Max 1000 characters').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'found' && !data.verification_question?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['verification_question'],
        message: 'Found items need a verification question',
      })
    }
  })

export type ItemFormValues = z.infer<typeof itemFormSchema>

interface LocalPhoto {
  id: string
  file: File
  url: string
}

export interface ItemFormProps {
  mode: 'create' | 'edit'
  initialType: ItemType
  initialItem?: Item
  prefillPhoto?: File | null
  submitting: boolean
  onSubmit: (values: ItemFormValues, newFiles: File[], deletedImageIds: string[]) => Promise<void>
}

const STEPS = [
  { id: 1, label: 'Photos & Category' },
  { id: 2, label: 'Item Details' },
  { id: 3, label: 'Location & Verify' },
] as const

export function ItemForm({
  mode,
  initialType,
  initialItem,
  prefillPhoto,
  submitting,
  onSubmit,
}: ItemFormProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [existingImages, setExistingImages] = useState<ItemImage[]>(initialItem?.images ?? [])
  const [deletedImageIds, setDeletedImageIds] = useState<string[]>([])
  const [localPhotos, setLocalPhotos] = useState<LocalPhoto[]>([])
  const [compressing, setCompressing] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const initialParsedPlace = initialItem?.location_name
    ? parseLocationName(initialItem.location_name)
    : null
  const [placeSelection, setPlaceSelection] = useState<PlaceSelection>(() => {
    if (!initialItem?.location_name) return null
    return initialParsedPlace ? { kind: 'place', place: initialParsedPlace.place } : { kind: 'other' }
  })
  const [placeDetail, setPlaceDetail] = useState<string>(() => initialParsedPlace?.detail ?? '')
  const [otherLocationText, setOtherLocationText] = useState<string>(() =>
    initialItem?.location_name && !initialParsedPlace ? initialItem.location_name : '',
  )

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: {
      type: initialItem?.type ?? initialType,
      category: (initialItem?.category as ItemFormValues['category']) ?? undefined,
      title: initialItem?.title ?? '',
      brand: initialItem?.brand ?? '',
      model: initialItem?.model ?? '',
      color: initialItem?.color ?? '',
      description: initialItem?.description ?? '',
      location_name: initialItem?.location_name ?? '',
      latitude: initialItem?.latitude ?? null,
      longitude: initialItem?.longitude ?? null,
      event_date: initialItem?.event_date ?? todayIso(),
      verification_question: initialItem?.verification_question ?? '',
      private_details: initialItem?.private_details ?? '',
    },
  })

  const itemType = form.watch('type')
  const titleVal = form.watch('title') ?? ''
  const descVal = form.watch('description') ?? ''
  const latVal = form.watch('latitude')
  const lngVal = form.watch('longitude')
  const totalPhotos = existingImages.length + localPhotos.length

  // Pre-fill photo when arriving from the Scan flow.
  useEffect(() => {
    if (!prefillPhoto) return
    const url = URL.createObjectURL(prefillPhoto)
    setLocalPhotos([{ id: crypto.randomUUID(), file: prefillPhoto, url }])
    return () => URL.revokeObjectURL(url)
  }, [prefillPhoto])

  // Clean up object URLs on unmount.
  useEffect(() => {
    return () => {
      for (const p of localPhotos) URL.revokeObjectURL(p.url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return
    setPhotoError(null)
    const remaining = MAX_IMAGES_PER_ITEM - totalPhotos
    if (remaining <= 0) {
      setPhotoError(`You can upload up to ${MAX_IMAGES_PER_ITEM} photos.`)
      return
    }
    const chosen = Array.from(fileList).slice(0, remaining)
    if (fileList.length > remaining) {
      toast.info(`Only the first ${remaining} photo(s) were added (max ${MAX_IMAGES_PER_ITEM}).`)
    }

    setCompressing(true)
    try {
      const added: LocalPhoto[] = []
      for (const raw of chosen) {
        if (!isSupportedImage(raw)) {
          toast.error(`${raw.name}: Please use JPG, PNG or WEBP images.`)
          continue
        }
        const compressed = await compressImage(raw)
        if (compressed.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
          toast.error(`${raw.name} is still larger than ${MAX_IMAGE_SIZE_MB} MB after compression.`)
          continue
        }
        added.push({
          id: crypto.randomUUID(),
          file: compressed,
          url: URL.createObjectURL(compressed),
        })
      }
      if (added.length > 0) setLocalPhotos((prev) => [...prev, ...added])
    } catch {
      toast.error('Could not process one of the selected photos.')
    } finally {
      setCompressing(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function removeLocalPhoto(id: string) {
    setLocalPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.url)
      return prev.filter((p) => p.id !== id)
    })
  }

  function removeExistingPhoto(id: string) {
    if (itemType === 'found' && totalPhotos <= 1) {
      toast.error('Found items must have at least one photo.')
      return
    }
    setExistingImages((prev) => prev.filter((img) => img.id !== id))
    setDeletedImageIds((prev) => [...prev, id])
  }

  function handlePlaceChange(next: PlaceSelection) {
    const wasOther = placeSelection?.kind === 'other'
    setPlaceSelection(next)

    if (next?.kind === 'place') {
      form.setValue('location_name', buildLocationName(next.place, placeDetail), {
        shouldValidate: true,
      })
      form.setValue('latitude', next.place.lat)
      form.setValue('longitude', next.place.lng)
      return
    }

    if (next?.kind === 'other') {
      if (!wasOther) {
        // Clear coordinates from any previously chosen campus place so the post never keeps stale GPS.
        form.setValue('latitude', null)
        form.setValue('longitude', null)
        form.setValue('location_name', otherLocationText, { shouldValidate: false })
        form.clearErrors('location_name')
      }
      return
    }

    form.setValue('location_name', '')
    form.setValue('latitude', null)
    form.setValue('longitude', null)
  }

  function handleDetailChange(raw: string) {
    const detail = raw.slice(0, 120)
    setPlaceDetail(detail)
    if (placeSelection?.kind === 'place') {
      form.setValue('location_name', buildLocationName(placeSelection.place, detail), {
        shouldValidate: true,
      })
    }
  }

  function handleOtherLocationChange(value: string) {
    setOtherLocationText(value)
    form.setValue('location_name', value, { shouldValidate: true })
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      toast.error('Location is not supported by your browser.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        form.setValue('latitude', Number(pos.coords.latitude.toFixed(6)))
        form.setValue('longitude', Number(pos.coords.longitude.toFixed(6)))
        setLocating(false)
        toast.success('GPS coordinates saved')
      },
      () => {
        setLocating(false)
        toast.error('Could not get your location. You can still type the place name.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  async function goNext() {
    if (step === 1) {
      setPhotoError(null)
      const valid = await form.trigger(['type', 'category'])
      if (itemType === 'found' && totalPhotos < 1) {
        setPhotoError('Please add at least 1 photo of the found item.')
        return
      }
      if (!valid) return
      setStep(2)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (step === 2) {
      const valid = await form.trigger(['title', 'brand', 'model', 'color', 'description'])
      if (!valid) return
      setStep(3)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  function goBack() {
    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleFinalSubmit = form.handleSubmit(async (values) => {
    if (values.type === 'found' && totalPhotos < 1) {
      setStep(1)
      setPhotoError('Please add at least 1 photo of the found item.')
      return
    }
    await onSubmit(
      values,
      localPhotos.map((p) => p.file),
      deletedImageIds,
    )
  })

  const values = form.getValues()

  return (
    <form onSubmit={handleFinalSubmit} noValidate className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
        {STEPS.map((s, idx) => {
          const active = step === s.id
          const done = step > s.id
          return (
            <div key={s.id} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (done || mode === 'edit') setStep(s.id)
                }}
                disabled={!done && !active && mode !== 'edit'}
                className={cn(
                  'flex items-center gap-1.5 text-left text-xs font-medium transition-colors',
                  active && 'text-primary',
                  (done || mode === 'edit') && !active && 'text-foreground',
                  !active && !done && mode !== 'edit' && 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    active && 'bg-primary text-primary-foreground',
                    done && 'bg-emerald-600 text-white',
                    !active && !done && 'bg-muted text-muted-foreground',
                  )}
                >
                  {done ? <Check className="size-3.5" /> : s.id}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
              {idx < STEPS.length - 1 && (
                <div className={cn('h-0.5 flex-1 rounded-full', done ? 'bg-emerald-500' : 'bg-border')} />
              )}
            </div>
          )
        })}
      </div>
      <p className="text-xs font-medium text-muted-foreground sm:hidden">
        Step {step} of 3 — {STEPS[step - 1].label}
      </p>

      {/* STEP 1: Photos + Type + Category */}
      {step === 1 && (
        <div className="space-y-5 rounded-2xl border border-border bg-card p-4">
          {mode === 'create' ? (
            <div className="space-y-2">
              <Label>Post type</Label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['found', 'lost'] as const).map((t) => {
                  const selected = itemType === t
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        form.setValue('type', t)
                        setPhotoError(null)
                      }}
                      className={cn(
                        'flex min-h-12 flex-col items-center justify-center rounded-xl border-2 px-3 py-2 text-sm font-semibold transition-all',
                        selected && t === 'found' && 'border-found bg-found-soft text-found-foreground',
                        selected && t === 'lost' && 'border-lost bg-lost-soft text-lost-foreground',
                        !selected && 'border-border bg-background text-muted-foreground hover:bg-muted/50',
                      )}
                    >
                      {t === 'found' ? 'I Found an Item' : 'I Lost an Item'}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <TypeBadge type={itemType} />
              <span className="text-xs text-muted-foreground">Item type cannot be changed after posting.</span>
            </div>
          )}

          {/* Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>
                Photos {itemType === 'found' ? <span className="text-destructive">*</span> : '(optional)'}
              </Label>
              <span className="text-xs text-muted-foreground">
                {totalPhotos} / {MAX_IMAGES_PER_ITEM}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {itemType === 'found'
                ? 'At least 1 clear photo is required so AI matching can help the owner find it.'
                : 'Adding a photo makes AI matching much more accurate.'}
            </p>

            <div className="grid grid-cols-3 gap-2.5">
              {existingImages.map((img) => (
                <div key={img.id} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
                  <img src={img.url} alt="Item photo" className="size-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => removeExistingPhoto(img.id)}
                    className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}

              {localPhotos.map((photo) => (
                <div key={photo.id} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
                  <img src={photo.url} alt="Selected upload" className="size-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove selected photo"
                    onClick={() => removeLocalPhoto(photo.id)}
                    className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}

              {totalPhotos < MAX_IMAGES_PER_ITEM && (
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-muted/40 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted"
                >
                  {compressing ? (
                    <>
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Compressing…</span>
                    </>
                  ) : (
                    <>
                      <Upload className="size-5" />
                      <span>Add photo</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => void handleAddFiles(e.target.files)}
            />
            {photoError && <p className="text-xs font-medium text-destructive">{photoError}</p>}
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label htmlFor="category">
              Category <span className="text-destructive">*</span>
            </Label>
            <Controller
              control={form.control}
              name="category"
              render={({ field }) => (
                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                  <SelectTrigger id="category" className="h-11 w-full rounded-xl">
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {form.formState.errors.category && (
              <p className="text-xs font-medium text-destructive">
                {form.formState.errors.category.message}
              </p>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Details */}
      {step === 2 && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="title">
                Title <span className="text-destructive">*</span>
              </Label>
              <span className="text-xs text-muted-foreground">{titleVal.length}/100</span>
            </div>
            <Input
              id="title"
              placeholder={itemType === 'found' ? 'e.g. Black iPhone 13' : 'e.g. Blue JanSport backpack'}
              maxLength={100}
              className="h-11 rounded-xl"
              {...form.register('title')}
            />
            {form.formState.errors.title && (
              <p className="text-xs font-medium text-destructive">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="brand">Brand (optional)</Label>
              <Input id="brand" placeholder="e.g. Apple" maxLength={100} className="h-11 rounded-xl" {...form.register('brand')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="model">Model (optional)</Label>
              <Input id="model" placeholder="e.g. iPhone 13" maxLength={100} className="h-11 rounded-xl" {...form.register('model')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="color">Colour (optional)</Label>
            <Input id="color" placeholder="e.g. Black, Silver, Navy blue" maxLength={50} className="h-11 rounded-xl" {...form.register('color')} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="description">
                Description <span className="text-destructive">*</span>
              </Label>
              <span className="text-xs text-muted-foreground">{descVal.length}/1000</span>
            </div>
            <Textarea
              id="description"
              rows={4}
              maxLength={1000}
              placeholder="Describe distinguishing features (scratches, case, stickers), without giving away your verification answer."
              className="rounded-xl"
              {...form.register('description')}
            />
            {form.formState.errors.description && (
              <p className="text-xs font-medium text-destructive">{form.formState.errors.description.message}</p>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Location, Date, Verification & Review */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="campus-place-picker">
                  {itemType === 'found' ? 'Where was it found?' : 'Where did you lose it?'}{' '}
                  <span className="text-destructive">*</span>
                </Label>
                <PlacePicker
                  id="campus-place-picker"
                  value={placeSelection}
                  onChange={handlePlaceChange}
                  invalid={Boolean(form.formState.errors.location_name) && placeSelection?.kind !== 'other'}
                  describedBy={form.formState.errors.location_name ? 'location-error' : undefined}
                />
                {form.formState.errors.location_name && placeSelection?.kind !== 'other' && (
                  <p id="location-error" className="text-xs font-medium text-destructive">
                    {form.formState.errors.location_name.message}
                  </p>
                )}
              </div>

              {placeSelection?.kind === 'place' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="location-detail">More detail (optional)</Label>
                    <span className="text-xs text-muted-foreground">{placeDetail.length}/120</span>
                  </div>
                  <Input
                    id="location-detail"
                    value={placeDetail}
                    onChange={(e) => handleDetailChange(e.target.value)}
                    placeholder="e.g. Level 2, near the printers"
                    maxLength={120}
                    className="h-11 rounded-xl"
                  />
                </div>
              )}

              {placeSelection?.kind === 'other' && (
                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="location_name">
                      Place name <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
                      <Input
                        id="location_name"
                        value={otherLocationText}
                        onChange={(e) => handleOtherLocationChange(e.target.value)}
                        placeholder="e.g. LRT Gombak station, outside campus"
                        maxLength={200}
                        aria-invalid={Boolean(form.formState.errors.location_name) || undefined}
                        aria-describedby={form.formState.errors.location_name ? 'location-error' : undefined}
                        className="h-11 rounded-xl pl-9"
                      />
                    </div>
                    {form.formState.errors.location_name && (
                      <p id="location-error" className="text-xs font-medium text-destructive">
                        {form.formState.errors.location_name.message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleUseMyLocation}
                      disabled={locating}
                      className="h-9 rounded-lg"
                    >
                      {locating ? <Loader2 className="size-3.5 animate-spin" /> : <Navigation className="size-3.5" />}
                      Use my location
                    </Button>
                    {latVal != null && lngVal != null && (
                      <button
                        type="button"
                        onClick={() => {
                          form.setValue('latitude', null)
                          form.setValue('longitude', null)
                        }}
                        className="text-xs text-muted-foreground underline"
                      >
                        GPS attached ({latVal.toFixed(3)}, {lngVal.toFixed(3)}) · Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="event_date">
                {itemType === 'found' ? 'Date found' : 'Date lost'}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="event_date"
                type="date"
                max={todayIso()}
                className="h-11 rounded-xl"
                {...form.register('event_date')}
              />
              {form.formState.errors.event_date && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.event_date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="verification_question">
                Verification question{' '}
                {itemType === 'found' ? <span className="text-destructive">*</span> : '(optional)'}
              </Label>
              <Input
                id="verification_question"
                placeholder="e.g. What is the lock screen wallpaper? / What sticker is on the back?"
                maxLength={300}
                className="h-11 rounded-xl"
                {...form.register('verification_question')}
              />
              <p className="text-xs text-muted-foreground">
                Shown publicly so the claimant must answer correctly before you share contact details.
              </p>
              {form.formState.errors.verification_question && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.verification_question.message}
                </p>
              )}
            </div>

            {itemType === 'lost' && (
              <div className="space-y-1.5 rounded-xl border border-primary/20 bg-primary/5 p-3">
                <Label htmlFor="private_details" className="flex items-center gap-1.5">
                  <Lock className="size-3.5 text-primary" />
                  Private details (optional, only visible to you)
                </Label>
                <Textarea
                  id="private_details"
                  rows={2}
                  maxLength={1000}
                  placeholder="Hidden clues only you know (e.g. serial number, note inside wallet) to verify finders."
                  className="rounded-xl bg-card"
                  {...form.register('private_details')}
                />
              </div>
            )}
          </div>

          {/* Quick Review Summary */}
          <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quick review
            </p>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <TypeBadge type={values.type} />
                <span className="font-semibold text-foreground">{values.title || 'Untitled item'}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {values.category ? categoryLabel(values.category, true) : 'No category'} · {totalPhotos}{' '}
                photo{totalPhotos === 1 ? '' : 's'} · {formatDate(values.event_date)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Navigation buttons */}
      <div className="flex items-center gap-3 pt-1">
        {step > 1 && (
          <Button type="button" variant="outline" onClick={goBack} className="h-12 flex-1 rounded-xl">
            <ArrowLeft className="size-4" />
            Back
          </Button>
        )}

        {step < 3 ? (
          <Button
            key="step-next"
            type="button"
            onClick={(e) => {
              e.preventDefault()
              void goNext()
            }}
            disabled={compressing}
            className="h-12 flex-1 rounded-xl"
          >
            Next
            <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button key="step-submit" type="submit" disabled={submitting} className="h-12 flex-1 rounded-xl">
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {mode === 'create' ? 'Posting…' : 'Saving…'}
              </>
            ) : (
              <>
                <Camera className="size-4" />
                {mode === 'create' ? 'Post item' : 'Save changes'}
              </>
            )}
          </Button>
        )}
      </div>
    </form>
  )
}
