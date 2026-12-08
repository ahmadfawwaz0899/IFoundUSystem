// Types copied from the API contract (FRONTEND_AGENT_BRIEF.md Section 9.3).
// Field names are snake_case to match the backend JSON exactly. Do not rename them.

export type ItemType = 'lost' | 'found'
export type ItemStatus = 'open' | 'claimed' | 'resolved'
export type ClaimStatus = 'pending' | 'approved' | 'rejected'
export type MatchLabel = 'strong' | 'possible' | 'none'

export interface UserSummary {
  id: string
  full_name: string
  avatar_url: string | null
}

export interface Profile {
  id: string
  full_name: string
  email: string
  phone_whatsapp: string // "60123456789"
  avatar_url: string | null
  created_at: string
}

export interface ItemImage {
  id: string
  url: string
}

export interface Item {
  id: string
  type: ItemType
  title: string
  category: string // see CATEGORIES in lib/categories.ts
  brand: string | null
  model: string | null
  color: string | null
  description: string
  location_name: string
  latitude: number | null
  longitude: number | null
  event_date: string // "2026-12-03"
  verification_question: string | null
  private_details?: string | null // ONLY present when is_mine is true
  status: ItemStatus
  images: ItemImage[]
  owner: UserSummary // never includes phone or email
  is_mine: boolean
  created_at: string
  updated_at: string
}

export interface MatchBreakdown {
  // Each 0-100, or null when that signal could not be computed.
  image: number | null
  text: number | null
  category: number | null
  location: number | null
  time: number | null
}

export interface Match {
  item: Item
  score: number // 0-100, one decimal, e.g. 87.5
  label: MatchLabel // strong >= 80, possible 60-79.9, none < 60 (only with show_all)
  breakdown: MatchBreakdown
}

export interface Claim {
  id: string
  item: Item
  claimer: UserSummary
  answer_text: string // visible only to the item owner and the claimer
  proof_image_url: string | null
  status: ClaimStatus
  is_incoming: boolean // true if I am the item owner reviewing this claim
  created_at: string
  reviewed_at: string | null
}

export interface Contact {
  full_name: string
  email: string
  phone_whatsapp: string // "60123456789"
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

// FastAPI error body: { "detail": "Item not found" } or, for 422, a list of { loc, msg, type }.
export interface ValidationErrorEntry {
  loc: (string | number)[]
  msg: string
  type: string
}

export interface ApiErrorBody {
  detail: string | ValidationErrorEntry[]
}
