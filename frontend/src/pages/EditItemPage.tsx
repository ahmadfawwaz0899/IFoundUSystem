import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useDeleteItemImage,
  useItem,
  useUpdateItem,
  useUploadItemImages,
} from '@/api/items'
import { errorMessage } from '@/api/client'
import { ItemForm, type ItemFormValues } from '@/components/items/ItemForm'
import { ErrorState } from '@/components/common/StateViews'

export function EditItemPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const itemQuery = useItem(id)
  const item = itemQuery.data

  const updateItem = useUpdateItem(id ?? '')
  const uploadImages = useUploadItemImages(id ?? '')
  const deleteImage = useDeleteItemImage(id ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(values: ItemFormValues, newFiles: File[], deletedImageIds: string[]) {
    if (!item) return
    setSaving(true)
    try {
      // 1. Upload new images first so deleting an old image won't violate the "min 1 photo" rule on found items.
      if (newFiles.length > 0) {
        await uploadImages.mutateAsync(newFiles)
      }
      // 2. Remove deleted images.
      for (const imageId of deletedImageIds) {
        await deleteImage.mutateAsync(imageId)
      }
      // 3. Patch text fields.
      await updateItem.mutateAsync({
        title: values.title,
        category: values.category,
        brand: values.brand?.trim() || null,
        model: values.model?.trim() || null,
        color: values.color?.trim() || null,
        description: values.description,
        location_name: values.location_name,
        latitude: values.latitude ?? null,
        longitude: values.longitude ?? null,
        event_date: values.event_date,
        verification_question: values.verification_question?.trim() || null,
        private_details: item.type === 'lost' ? values.private_details?.trim() || null : undefined,
      })
      toast.success('Changes saved!')
      navigate(`/items/${item.id}`, { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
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
        <h1 className="text-lg font-bold tracking-tight">Edit item</h1>
      </div>

      {itemQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : itemQuery.isError || !item ? (
        <ErrorState
          message={itemQuery.isError ? errorMessage(itemQuery.error) : 'Item not found.'}
          onRetry={() => void itemQuery.refetch()}
        />
      ) : !item.is_mine ? (
        <ErrorState title="Not allowed" message="You can only edit items you posted." />
      ) : (
        <ItemForm
          mode="edit"
          initialType={item.type}
          initialItem={item}
          submitting={saving}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  )
}
