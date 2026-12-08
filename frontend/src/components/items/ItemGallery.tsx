import { useState } from 'react'
import { ChevronLeft, ChevronRight, Expand, ImageOff } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ItemImage } from '@/types/api'

interface ItemGalleryProps {
  images: ItemImage[]
  title: string
}

export function ItemGallery({ images, title }: ItemGalleryProps) {
  const [index, setIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)

  if (images.length === 0) {
    return (
      <div className="flex aspect-4/3 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-muted/60 text-muted-foreground">
        <ImageOff className="size-8" />
        <p className="text-sm font-medium">No photos provided</p>
      </div>
    )
  }

  const safeIndex = Math.min(index, images.length - 1)
  const current = images[safeIndex]

  const prev = () => setIndex((i) => (i - 1 + images.length) % images.length)
  const next = () => setIndex((i) => (i + 1) % images.length)

  return (
    <div className="space-y-2.5">
      <div className="relative aspect-4/3 w-full overflow-hidden rounded-2xl border border-border bg-muted">
        <img
          src={current.url}
          alt={`${title} — photo ${safeIndex + 1} of ${images.length}`}
          className="size-full cursor-zoom-in object-cover"
          onClick={() => setZoomOpen(true)}
        />

        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label="View larger photo"
          onClick={() => setZoomOpen(true)}
          className="absolute right-2.5 top-2.5 size-9 rounded-full bg-black/55 text-white hover:bg-black/75"
        >
          <Expand className="size-4" />
        </Button>

        {images.length > 1 && (
          <>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label="Previous photo"
              onClick={prev}
              className="absolute left-2.5 top-1/2 size-10 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/75"
            >
              <ChevronLeft className="size-5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label="Next photo"
              onClick={next}
              className="absolute right-2.5 top-1/2 size-10 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/75"
            >
              <ChevronRight className="size-5" />
            </Button>
            <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-medium text-white">
              {safeIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show photo ${i + 1}`}
              className={cn(
                'relative size-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all',
                i === safeIndex ? 'border-primary ring-2 ring-primary/25' : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              <img src={img.url} alt={`${title} thumbnail ${i + 1}`} className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-lg overflow-hidden border-none bg-black/95 p-2 text-white">
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <img
            src={current.url}
            alt={`${title} — full size`}
            className="max-h-[80dvh] w-full rounded-lg object-contain"
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
