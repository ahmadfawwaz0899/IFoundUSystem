// Holds the latest captured/uploaded scan photo and results in memory so we can pass
// a real File object between /scan, /scan/results, and /items/new without serialising it.
import type { ItemType, Match } from '@/types/api'

export interface ScanSession {
  file: File
  previewUrl: string
  /** "lost" if the user is looking for their lost item; "found" if they found an item. */
  userIntent: 'looking' | 'found'
  /** The type of items searched in POST /match/image ("found" when looking, "lost" when found). */
  searchType: ItemType
  category?: string
  q?: string
  showAll: boolean
  results: Match[]
}

let currentSession: ScanSession | null = null
let prefillPhoto: File | null = null

export function setScanSession(next: ScanSession | null) {
  if (currentSession && currentSession.previewUrl !== next?.previewUrl) {
    URL.revokeObjectURL(currentSession.previewUrl)
  }
  currentSession = next
}

export function getScanSession(): ScanSession | null {
  return currentSession
}

export function setPrefillPhoto(file: File | null) {
  prefillPhoto = file
}

export function consumePrefillPhoto(): File | null {
  const file = prefillPhoto
  prefillPhoto = null
  return file
}
