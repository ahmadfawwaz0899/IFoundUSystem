import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImagePlus, Loader2, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useCreateClaim } from '@/api/claims'
import { errorMessage } from '@/api/client'
import { compressImage, isSupportedImage, MAX_IMAGE_SIZE_MB } from '@/lib/images'
import type { Item } from '@/types/api'

const claimSchema = z.object({
  answer_text: z.string().trim().min(1, 'Please enter your answer').max(1000, 'Max 1000 characters'),
})

type ClaimFormValues = z.infer<typeof claimSchema>

interface ClaimFormDialogProps {
  item: Item
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ClaimFormDialog({ item, open, onOpenChange }: ClaimFormDialogProps) {
  const navigate = useNavigate()
  const createClaim = useCreateClaim(item.id)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofUrl, setProofUrl] = useState<string | null>(null)
  const [compressing, setCompressing] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const form = useForm<ClaimFormValues>({
    resolver: zodResolver(claimSchema),
    defaultValues: { answer_text: '' },
  })

  function clearProof() {
    if (proofUrl) URL.revokeObjectURL(proofUrl)
    setProofFile(null)
    setProofUrl(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function handleFileChange(file: File | undefined) {
    if (!file) return
    if (!isSupportedImage(file)) {
      toast.error('Please upload a JPG, PNG or WEBP photo.')
      return
    }
    setCompressing(true)
    try {
      const compressed = await compressImage(file)
      if (compressed.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
        toast.error(`Photo must be under ${MAX_IMAGE_SIZE_MB} MB.`)
        return
      }
      clearProof()
      setProofFile(compressed)
      setProofUrl(URL.createObjectURL(compressed))
    } catch {
      toast.error('Could not process that photo.')
    } finally {
      setCompressing(false)
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const claim = await createClaim.mutateAsync({
        answerText: values.answer_text,
        proofImage: proofFile,
      })
      toast.success('Claim submitted! Waiting for the poster to review.')
      clearProof()
      form.reset()
      onOpenChange(false)
      navigate(`/claims/${claim.id}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  })

  const heading = item.type === 'found' ? 'Claim this item' : 'Report that you found this'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            {heading}
          </DialogTitle>
          <DialogDescription>
            Your answer is only shown to the poster. Contact buttons unlock after approval.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {item.verification_question && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Verification question
              </p>
              <p className="mt-1 text-sm font-medium text-foreground">{item.verification_question}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="claim-answer">
              {item.verification_question ? 'Your answer' : 'How can the poster verify this?'}{' '}
              <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="claim-answer"
              rows={4}
              maxLength={1000}
              placeholder={
                item.type === 'found'
                  ? 'Describe details only the true owner would know…'
                  : 'Describe where you found it and any unique details…'
              }
              className="rounded-xl"
              {...form.register('answer_text')}
            />
            {form.formState.errors.answer_text && (
              <p className="text-xs font-medium text-destructive">
                {form.formState.errors.answer_text.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Proof photo (optional)</Label>
            {proofUrl ? (
              <div className="relative h-36 w-full overflow-hidden rounded-xl border border-border bg-muted">
                <img src={proofUrl} alt="Proof attachment" className="size-full object-cover" />
                <button
                  type="button"
                  onClick={clearProof}
                  aria-label="Remove proof photo"
                  className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={compressing}
                onClick={() => fileRef.current?.click()}
                className="h-11 w-full rounded-xl border-dashed"
              >
                {compressing ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Compressing…
                  </>
                ) : (
                  <>
                    <ImagePlus className="size-4" />
                    Attach proof photo (receipt, photo, etc.)
                  </>
                )}
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-11 flex-1 rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createClaim.isPending || compressing}
              className="h-11 flex-1 rounded-xl"
            >
              {createClaim.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Submitting…
                </>
              ) : (
                'Submit claim'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
