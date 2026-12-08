import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useCreateItem } from '@/api/items'
import { errorMessage } from '@/api/client'
import { consumePrefillPhoto } from '@/lib/scanState'
import type { ItemType } from '@/types/api'
import { ItemForm, type ItemFormValues } from '@/components/items/ItemForm'

export function PostItemPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryType: ItemType = searchParams.get('type') === 'lost' ? 'lost' : 'found'
  const [prefillPhoto] = useState<File | null>(() => consumePrefillPhoto())
  const createItem = useCreateItem()

  async function handleSubmit(values: ItemFormValues, newFiles: File[]) {
    try {
      const created = await createItem.mutateAsync({
        type: values.type,
        title: values.title,
        category: values.category,
        brand: values.brand,
        model: values.model,
        color: values.color,
        description: values.description,
        location_name: values.location_name,
        latitude: values.latitude,
        longitude: values.longitude,
        event_date: values.event_date,
        verification_question: values.verification_question,
        private_details: values.type === 'lost' ? values.private_details : undefined,
        images: newFiles,
      })
      toast.success('Item posted!')
      navigate(`/items/${created.id}`, { replace: true })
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
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            {queryType === 'found' ? 'Post a found item' : 'Post a lost item'}
          </h1>
          <p className="text-xs text-muted-foreground">
            {prefillPhoto ? 'Photo pre-filled from your scan.' : 'Fill in the details so AI can find matches.'}
          </p>
        </div>
      </div>

      <ItemForm
        mode="create"
        initialType={queryType}
        prefillPhoto={prefillPhoto}
        submitting={createItem.isPending}
        onSubmit={handleSubmit}
      />
    </div>
  )
}
