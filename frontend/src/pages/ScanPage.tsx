import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Camera,
  CameraOff,
  Loader2,
  PackageCheck,
  PackageSearch,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { matchImage } from '@/api/match'
import { errorMessage } from '@/api/client'
import { CATEGORIES } from '@/lib/categories'
import { compressImage, isSupportedImage } from '@/lib/images'
import { useShowAllScores } from '@/lib/demoSettings'
import { setScanSession } from '@/lib/scanState'
import type { ItemType } from '@/types/api'

type CameraState = 'starting' | 'ready' | 'unavailable'

export function ScanPage() {
  const navigate = useNavigate()
  const [showAll] = useShowAllScores()

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [cameraState, setCameraState] = useState<CameraState>('starting')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [capturedFile, setCapturedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [category, setCategory] = useState<string>('none')
  const [keywords, setKeywords] = useState('')
  const [matching, setMatching] = useState(false)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('unavailable')
      setCameraError('Live camera is not available on this device or connection. Upload a photo instead.')
      return
    }
    setCameraState('starting')
    setCameraError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setCameraState('ready')
    } catch {
      setCameraState('unavailable')
      setCameraError('Camera permission denied or unavailable. You can upload a photo below.')
    }
  }, [stopCamera])

  // Start camera when entering capture mode; always stop tracks when leaving the page (Section 11).
  useEffect(() => {
    if (!capturedFile) {
      void startCamera()
    }
    return () => {
      stopCamera()
    }
  }, [capturedFile, startCamera, stopCamera])

  // Revoke local preview URL if user discards it without navigating to results.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function handleCaptureFrame() {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) {
      toast.error('Camera is still loading. Try again in a moment.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error('Could not capture photo.')
          return
        }
        const file = new File([blob], `scan-${Date.now()}.jpg`, { type: 'image/jpeg' })
        stopCamera()
        setCapturedFile(file)
        setPreviewUrl(URL.createObjectURL(file))
      },
      'image/jpeg',
      0.9,
    )
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) return
    if (!isSupportedImage(file) && !file.type.startsWith('image/')) {
      toast.error('Please select a JPG, PNG or WEBP photo.')
      return
    }
    stopCamera()
    setCapturedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleRetake() {
    setCapturedFile(null)
    setPreviewUrl(null)
  }

  async function handleRunMatch(intent: 'looking' | 'found') {
    if (!capturedFile) return
    setMatching(true)
    try {
      const compressed = await compressImage(capturedFile)
      // Looking for lost item -> search "found" posts; Found an item -> search "lost" posts.
      const searchType: ItemType = intent === 'looking' ? 'found' : 'lost'
      const chosenCategory = category === 'none' ? undefined : category
      const results = await matchImage({
        image: compressed,
        type: searchType,
        category: chosenCategory,
        q: keywords.trim() || undefined,
        show_all: showAll,
      })

      const sessionPreview = URL.createObjectURL(compressed)
      setScanSession({
        file: compressed,
        previewUrl: sessionPreview,
        userIntent: intent,
        searchType,
        category: chosenCategory,
        q: keywords.trim() || undefined,
        showAll,
        results,
      })
      navigate('/scan/results')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setMatching(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">AI Scan & Match</h1>
        <p className="text-xs text-muted-foreground">
          Snap or upload a photo of the item to find visual matches automatically.
        </p>
      </div>

      {!capturedFile ? (
        /* Step 1: Camera preview + upload fallback */
        <div className="space-y-4">
          <div className="relative h-[54dvh] max-h-104 min-h-72 w-full overflow-hidden rounded-3xl border border-border bg-slate-950 shadow-sm">
            {cameraState !== 'unavailable' ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="size-full object-cover"
                />
                {/* Framing guide overlay */}
                <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-white/35" />

                {cameraState === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-white">
                    <Loader2 className="size-7 animate-spin" />
                    <p className="text-sm font-medium">Opening camera…</p>
                  </div>
                )}

                {cameraState === 'ready' && (
                  <div className="absolute inset-x-0 bottom-5 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      aria-label="Capture photo"
                      className="flex size-18 items-center justify-center rounded-full border-4 border-white bg-white/25 p-1.5 backdrop-blur-xs transition-transform active:scale-95"
                    >
                      <span className="size-full rounded-full bg-white" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center text-slate-200">
                <div className="flex size-14 items-center justify-center rounded-full bg-white/10">
                  <CameraOff className="size-7" />
                </div>
                <p className="text-sm font-medium">{cameraError}</p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-11 rounded-xl"
                  >
                    <Upload className="size-4" />
                    Upload a photo
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void startCamera()}
                    className="h-11 rounded-xl"
                  >
                    <RefreshCw className="size-4" />
                    Retry camera
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Always-visible upload fallback (Section 11.3) */}
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            className="h-12 w-full rounded-xl bg-card"
          >
            <Upload className="size-4" />
            Upload a photo from gallery
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
        </div>
      ) : (
        /* Step 2: Photo preview + intent question ("Looking for this?" vs "Found this?") */
        <div className="relative space-y-4">
          <div className="relative aspect-4/3 w-full overflow-hidden rounded-2xl border border-border bg-muted">
            {previewUrl && (
              <img src={previewUrl} alt="Captured item preview" className="size-full object-cover" />
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={matching}
              onClick={handleRetake}
              className="absolute right-3 top-3 h-9 rounded-full bg-black/65 text-white hover:bg-black/80"
            >
              <Camera className="size-3.5" />
              Retake
            </Button>
          </div>

          {/* Optional hints to improve AI matching */}
          <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Optional hints (improves accuracy)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="scan-category" className="text-xs">
                  Category
                </Label>
                <Select value={category} onValueChange={setCategory} disabled={matching}>
                  <SelectTrigger id="scan-category" className="h-10 w-full rounded-xl">
                    <SelectValue placeholder="Any category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Any category</SelectItem>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.short}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="scan-keywords" className="text-xs">
                  Extra keywords
                </Label>
                <Input
                  id="scan-keywords"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  disabled={matching}
                  placeholder="e.g. black iPhone, cracked case"
                  className="h-10 rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Intent buttons (Section 11.4) */}
          <div className="space-y-2.5 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-center text-base font-bold text-foreground">
              Are you looking for this item, or did you find it?
            </h2>

            <Button
              type="button"
              disabled={matching}
              onClick={() => void handleRunMatch('looking')}
              className="h-13 w-full justify-start gap-3 rounded-xl px-4 text-left"
            >
              <PackageSearch className="size-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">I&apos;m looking for this</p>
                <p className="text-[11px] font-normal opacity-85">Match against found items</p>
              </div>
            </Button>

            <Button
              type="button"
              variant="secondary"
              disabled={matching}
              onClick={() => void handleRunMatch('found')}
              className="h-13 w-full justify-start gap-3 rounded-xl px-4 text-left"
            >
              <PackageCheck className="size-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">I found this</p>
                <p className="text-[11px] font-normal text-muted-foreground">
                  Check lost posts first, then post as found
                </p>
              </div>
            </Button>
          </div>

          {/* Matching overlay */}
          {matching && (
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background/85 px-6 text-center backdrop-blur-xs"
            >
              <div className="flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
                <Sparkles className="size-8 animate-pulse" />
              </div>
              <p className="text-base font-bold text-foreground">Finding matches…</p>
              <p className="max-w-xs text-xs text-muted-foreground">
                Our AI is comparing your photo against open posts. This may take a few seconds.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
