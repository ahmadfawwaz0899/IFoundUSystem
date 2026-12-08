// In-memory "database" for the mock API. Shapes follow Section 9.3 exactly once serialised
// (see handlers.ts). Changes (new posts, claims, ...) last until the page is reloaded.
import type { ClaimStatus, ItemStatus, ItemType } from '@/types/api'

export interface MockUser {
  id: string
  full_name: string
  email: string
  phone_whatsapp: string
  avatar_url: string | null
  created_at: string
}

export interface MockItem {
  id: string
  owner_id: string
  type: ItemType
  title: string
  category: string
  brand: string | null
  model: string | null
  color: string | null
  description: string
  location_name: string
  latitude: number | null
  longitude: number | null
  event_date: string
  verification_question: string | null
  private_details: string | null
  status: ItemStatus
  images: { id: string; url: string }[]
  created_at: string
  updated_at: string
}

export interface MockClaim {
  id: string
  item_id: string
  claimer_id: string
  answer_text: string
  proof_image_url: string | null
  status: ClaimStatus
  created_at: string
  reviewed_at: string | null
}

// ---------- Placeholder photos (SVG, so the mocks work offline) ----------

const CATEGORY_STYLE: Record<string, { emoji: string; from: string; to: string }> = {
  phone: { emoji: '📱', from: '#c7d2fe', to: '#6366f1' },
  wallet: { emoji: '👛', from: '#fde68a', to: '#d97706' },
  keys: { emoji: '🔑', from: '#fef3c7', to: '#ca8a04' },
  bag: { emoji: '🎒', from: '#bfdbfe', to: '#2563eb' },
  id_card: { emoji: '🪪', from: '#ddd6fe', to: '#7c3aed' },
  electronics: { emoji: '🎧', from: '#e2e8f0', to: '#475569' },
  bottle: { emoji: '🧴', from: '#a7f3d0', to: '#059669' },
  clothing: { emoji: '🧥', from: '#fecdd3', to: '#e11d48' },
  jewelry: { emoji: '⌚', from: '#f5d0fe', to: '#c026d3' },
  documents: { emoji: '📚', from: '#fed7aa', to: '#ea580c' },
  other: { emoji: '☂️', from: '#cbd5e1', to: '#334155' },
}

export function placeholderPhoto(category: string, variant = 0): string {
  const style = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.other
  const angle = (variant * 47) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
<defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${style.from}"/><stop offset="1" stop-color="${style.to}"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#g)"/>
<circle cx="${300 + variant * 20}" cy="300" r="170" fill="#ffffff" fill-opacity="0.25"/>
<text x="300" y="360" font-size="200" text-anchor="middle">${style.emoji}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// ---------- Helpers ----------

export function uuid(): string {
  return crypto.randomUUID()
}

function daysAgo(days: number, hour = 9): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - days)
  d.setUTCHours(hour, 15, 0, 0)
  return d.toISOString()
}

function dateDaysAgo(days: number): string {
  return daysAgo(days).slice(0, 10)
}

function photos(category: string, count = 1) {
  return Array.from({ length: count }, (_, i) => ({ id: uuid(), url: placeholderPhoto(category, i) }))
}

// ---------- Users ----------

export const ME_ID = '0b6f5c1e-2d4a-4e8b-9c3f-5a7d1e2b3c4d'

const SITI = '9d8e7f6a-5b4c-4d3e-8f2a-1b0c9d8e7f6a'
const WEIJIE = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const PRIYA = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const HAZIQ = '3c4d5e6f-7a8b-4c9d-0e1f-2a3b4c5d6e7f'
const NURUL = '4d5e6f7a-8b9c-4d0e-1f2a-3b4c5d6e7f8a'

export const users: MockUser[] = [
  { id: ME_ID, full_name: 'Ahmad Wan', email: 'ahmad.wan@example.com', phone_whatsapp: '60123456789', avatar_url: null, created_at: daysAgo(60) },
  { id: SITI, full_name: 'Siti Aminah', email: 'siti@example.com', phone_whatsapp: '60198765432', avatar_url: null, created_at: daysAgo(50) },
  { id: WEIJIE, full_name: 'Lim Wei Jie', email: 'weijie@example.com', phone_whatsapp: '60172233445', avatar_url: null, created_at: daysAgo(40) },
  { id: PRIYA, full_name: 'Priya Nair', email: 'priya@example.com', phone_whatsapp: '60163344556', avatar_url: null, created_at: daysAgo(35) },
  { id: HAZIQ, full_name: 'Muhammad Haziq', email: 'haziq@example.com', phone_whatsapp: '60134455667', avatar_url: null, created_at: daysAgo(30) },
  { id: NURUL, full_name: 'Nurul Izzah', email: 'nurul@example.com', phone_whatsapp: '60145566778', avatar_url: null, created_at: daysAgo(20) },
]

// ---------- Items ----------

type Seed = Omit<MockItem, 'id' | 'images' | 'created_at' | 'updated_at' | 'latitude' | 'longitude' | 'private_details' | 'status'> & {
  ago: number
  photoCount?: number
  status?: ItemStatus
  private_details?: string | null
}

const seeds: Seed[] = [
  // Found by other people
  { owner_id: SITI, type: 'found', title: 'Black iPhone 13', category: 'phone', brand: 'Apple', model: 'iPhone 13', color: 'black', description: 'Found on a table with a cracked clear case. Screen is locked.', location_name: 'Library level 2, near the printers', event_date: dateDaysAgo(1), verification_question: 'What is the lock screen wallpaper?', ago: 1, photoCount: 3 },
  { owner_id: WEIJIE, type: 'found', title: 'AirPods Pro charging case', category: 'electronics', brand: 'Apple', model: 'AirPods Pro 2', color: 'white', description: 'White AirPods case with both earbuds inside. Has a small scratch on the lid.', location_name: 'Cafeteria, Block B', event_date: dateDaysAgo(2), verification_question: 'What name is engraved on the case?', ago: 2, photoCount: 2 },
  { owner_id: PRIYA, type: 'found', title: 'Blue JanSport backpack', category: 'bag', brand: 'JanSport', model: null, color: 'blue', description: 'Blue backpack left at the bus stop. Contains some notebooks.', location_name: 'Main gate bus stop', event_date: dateDaysAgo(2), verification_question: 'What keychain is attached to the zip?', ago: 2 },
  { owner_id: HAZIQ, type: 'found', title: 'Honda car key with red tag', category: 'keys', brand: 'Honda', model: null, color: 'black', description: 'Car key with a red plastic tag and two small keys on the ring.', location_name: 'Parking lot C', event_date: dateDaysAgo(3), verification_question: 'What is written on the red tag?', ago: 3 },
  { owner_id: NURUL, type: 'found', title: 'Student ID card', category: 'id_card', brand: null, model: null, color: null, description: 'University student card in a clear holder. Name partly hidden for privacy.', location_name: 'Lecture Hall 3', event_date: dateDaysAgo(3), verification_question: 'What is your student ID number?', ago: 3 },
  { owner_id: SITI, type: 'found', title: 'Green Hydro Flask tumbler', category: 'bottle', brand: 'Hydro Flask', model: '32 oz', color: 'green', description: 'Green tumbler with a few dents and stickers on it.', location_name: 'Sports complex, badminton court', event_date: dateDaysAgo(4), verification_question: 'Describe one of the stickers.', ago: 4, photoCount: 2 },
  { owner_id: WEIJIE, type: 'found', title: 'Grey Uniqlo hoodie', category: 'clothing', brand: 'Uniqlo', model: null, color: 'grey', description: 'Grey zip hoodie, size M, left on a chair.', location_name: 'Computer Lab 1', event_date: dateDaysAgo(5), verification_question: 'What is inside the pocket?', ago: 5 },
  { owner_id: PRIYA, type: 'found', title: 'Calculus textbook', category: 'documents', brand: null, model: 'Stewart 8th edition', color: null, description: 'Calculus book with handwritten notes inside.', location_name: 'Library level 1, study area', event_date: dateDaysAgo(6), verification_question: 'Whose name is written on the first page?', ago: 6 },
  { owner_id: HAZIQ, type: 'found', title: 'Brown leather wallet', category: 'wallet', brand: 'Bonia', model: null, color: 'brown', description: 'Brown leather wallet, no cash inside but has some cards.', location_name: 'Surau, Block A', event_date: dateDaysAgo(7), verification_question: 'Which bank cards are inside?', ago: 7 },
  { owner_id: WEIJIE, type: 'found', title: 'Silver Casio watch', category: 'jewelry', brand: 'Casio', model: 'A158W', color: 'silver', description: 'Classic silver digital watch.', location_name: 'Gym changing room', event_date: dateDaysAgo(8), verification_question: 'What time is the alarm set to?', ago: 8, status: 'claimed' },
  { owner_id: NURUL, type: 'found', title: 'Navy blue umbrella', category: 'other', brand: null, model: null, color: 'navy', description: 'Foldable umbrella with a wooden handle.', location_name: 'Block C lobby', event_date: dateDaysAgo(9), verification_question: 'What colour is the strap?', ago: 9 },

  // Lost by other people
  { owner_id: PRIYA, type: 'lost', title: 'Samsung Galaxy S23', category: 'phone', brand: 'Samsung', model: 'Galaxy S23', color: 'lavender', description: 'Purple Samsung phone in a transparent case with a photo behind it.', location_name: 'Cafeteria, Block B', event_date: dateDaysAgo(1), verification_question: 'What photo is behind the case?', private_details: 'Photo of a cat behind the case', ago: 1 },
  { owner_id: HAZIQ, type: 'lost', title: 'Dell laptop charger', category: 'electronics', brand: 'Dell', model: '65W USB-C', color: 'black', description: 'Black USB-C charger, has my initials on a sticker.', location_name: 'Library level 3', event_date: dateDaysAgo(3), verification_question: null, private_details: 'Sticker says "MH"', ago: 3 },
  { owner_id: NURUL, type: 'lost', title: 'Gold bracelet', category: 'jewelry', brand: null, model: null, color: 'gold', description: 'Thin gold bracelet with a small heart charm. Sentimental value.', location_name: 'Between Block A and the library', event_date: dateDaysAgo(4), verification_question: 'What is engraved on the charm?', private_details: 'Engraved "N & A"', ago: 4 },
  { owner_id: SITI, type: 'lost', title: 'Black purse', category: 'wallet', brand: 'Charles & Keith', model: null, color: 'black', description: 'Small black purse with a gold zip.', location_name: 'Bus stop near the hostel', event_date: dateDaysAgo(5), verification_question: null, private_details: 'Has a pink Touch n Go card', ago: 5 },

  // My own posts (the logged-in mock user)
  { owner_id: ME_ID, type: 'lost', title: 'Black iPhone 13 with clear case', category: 'phone', brand: 'Apple', model: 'iPhone 13', color: 'black', description: 'Lost my black iPhone 13 with a clear case. The case is a bit cracked.', location_name: 'Library', event_date: dateDaysAgo(1), verification_question: 'What is the lock screen wallpaper?', private_details: 'Lock screen is a photo of Mount Kinabalu', ago: 1, photoCount: 1 },
  { owner_id: ME_ID, type: 'found', title: 'Pink tumbler', category: 'bottle', brand: 'Starbucks', model: null, color: 'pink', description: 'Pink tumbler with a straw found on a bench.', location_name: 'Lake garden bench', event_date: dateDaysAgo(2), verification_question: 'What is written at the bottom of the tumbler?', ago: 2 },
  { owner_id: ME_ID, type: 'found', title: 'Black umbrella', category: 'other', brand: null, model: null, color: 'black', description: 'Large black umbrella left at the entrance.', location_name: 'Engineering faculty entrance', event_date: dateDaysAgo(6), verification_question: 'What brand is printed on the handle?', ago: 6, status: 'claimed' },
  { owner_id: ME_ID, type: 'lost', title: 'Blue lanyard with room keys', category: 'keys', brand: null, model: null, color: 'blue', description: 'Blue university lanyard with two hostel keys.', location_name: 'Hostel block D', event_date: dateDaysAgo(12), verification_question: null, private_details: 'Key tag number 4-12', ago: 12, status: 'resolved' },
]

export const items: MockItem[] = seeds.map(({ ago, photoCount, status, private_details, ...seed }) => ({
  ...seed,
  id: uuid(),
  latitude: null,
  longitude: null,
  private_details: private_details ?? null,
  status: status ?? 'open',
  images: seed.type === 'found' || photoCount ? photos(seed.category, photoCount ?? 1) : [],
  created_at: daysAgo(ago, 10),
  updated_at: daysAgo(ago, 10),
}))

// Newest first, like the real API.
items.sort((a, b) => b.created_at.localeCompare(a.created_at))

// ---------- Claims ----------

function itemByTitle(title: string): MockItem {
  const found = items.find((i) => i.title === title)
  if (!found) throw new Error(`Mock item not found: ${title}`)
  return found
}

export const claims: MockClaim[] = [
  // Claims on MY posts (incoming)
  { id: uuid(), item_id: itemByTitle('Pink tumbler').id, claimer_id: PRIYA, answer_text: 'There is a small "P.N." written in marker at the bottom.', proof_image_url: placeholderPhoto('bottle', 3), status: 'pending', created_at: daysAgo(1, 14), reviewed_at: null },
  { id: uuid(), item_id: itemByTitle('Pink tumbler').id, claimer_id: NURUL, answer_text: 'I think it says Starbucks?', proof_image_url: null, status: 'rejected', created_at: daysAgo(2, 12), reviewed_at: daysAgo(1, 8) },
  { id: uuid(), item_id: itemByTitle('Black umbrella').id, claimer_id: WEIJIE, answer_text: 'The handle says "Fulton".', proof_image_url: null, status: 'approved', created_at: daysAgo(5, 11), reviewed_at: daysAgo(4, 9) },

  // Claims I made (outgoing)
  { id: uuid(), item_id: itemByTitle('Black iPhone 13').id, claimer_id: ME_ID, answer_text: 'The wallpaper is a photo of Mount Kinabalu at sunrise.', proof_image_url: null, status: 'pending', created_at: daysAgo(0, 2), reviewed_at: null },
  { id: uuid(), item_id: itemByTitle('Silver Casio watch').id, claimer_id: ME_ID, answer_text: 'The alarm is set to 6:30 AM.', proof_image_url: null, status: 'approved', created_at: daysAgo(7, 15), reviewed_at: daysAgo(6, 10) },
  { id: uuid(), item_id: itemByTitle('Brown leather wallet').id, claimer_id: ME_ID, answer_text: 'Maybank and CIMB cards.', proof_image_url: null, status: 'rejected', created_at: daysAgo(6, 16), reviewed_at: daysAgo(5, 9) },
]
