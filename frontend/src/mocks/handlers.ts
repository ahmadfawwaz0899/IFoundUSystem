// MSW handlers that mock EVERY endpoint in Section 9.4 with the exact response shapes,
// status codes and error format ({ detail }) of the real FastAPI backend.
import { delay, http, HttpResponse } from 'msw'
import { env } from '@/lib/env'
import { CATEGORY_VALUES } from '@/lib/categories'
import type { Claim, Contact, Item, Match, MatchBreakdown, Paginated, Profile, UserSummary } from '@/types/api'
import { claims, items, ME_ID, users, uuid, type MockClaim, type MockItem, type MockUser } from './data'

const API = env.apiBaseUrl.replace(/\/$/, '')
const MAX_IMAGES = 5

// ---------- Serialisers (apply the same privacy rules as the backend) ----------

function userById(id: string): MockUser {
  return users.find((u) => u.id === id)!
}

function me(): MockUser {
  return userById(ME_ID)
}

function toSummary(user: MockUser): UserSummary {
  return { id: user.id, full_name: user.full_name, avatar_url: user.avatar_url }
}

function toProfile(user: MockUser): Profile {
  return { ...user }
}

function toItem(row: MockItem): Item {
  const isMine = row.owner_id === ME_ID
  const { owner_id, private_details, ...rest } = row
  const item: Item = { ...rest, images: [...row.images], owner: toSummary(userById(owner_id)), is_mine: isMine }
  if (isMine) item.private_details = private_details // only the poster sees private details
  return item
}

function toClaim(row: MockClaim): Claim {
  const item = items.find((i) => i.id === row.item_id)!
  return {
    id: row.id,
    item: toItem(item),
    claimer: toSummary(userById(row.claimer_id)),
    answer_text: row.answer_text,
    proof_image_url: row.proof_image_url,
    status: row.status,
    is_incoming: item.owner_id === ME_ID,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at,
  }
}

function paginate<T>(rows: T[], url: URL): Paginated<T> | Response {
  const page = Number(url.searchParams.get('page') ?? 1)
  const pageSize = Number(url.searchParams.get('page_size') ?? 20)
  if (!Number.isInteger(page) || page < 1) return validationError(['query', 'page'], 'Input should be greater than or equal to 1')
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
    return validationError(['query', 'page_size'], 'Input should be less than or equal to 50')
  const start = (page - 1) * pageSize
  return { items: rows.slice(start, start + pageSize), total: rows.length, page, page_size: pageSize }
}

// ---------- Error helpers (FastAPI format) ----------

function error(status: number, detail: string) {
  return HttpResponse.json({ detail }, { status })
}

function validationError(loc: (string | number)[], msg: string) {
  return HttpResponse.json({ detail: [{ loc, msg, type: 'value_error' }] }, { status: 422 })
}

function isAuthorised(request: Request): boolean {
  return /^Bearer\s+\S+/.test(request.headers.get('Authorization') ?? '')
}

function notAuthenticated() {
  return error(401, 'Not authenticated')
}

function findItem(id: string) {
  return items.find((i) => i.id === id)
}

function findClaimForParty(id: string) {
  const claim = claims.find((c) => c.id === id)
  if (!claim) return undefined
  const item = findItem(claim.item_id)!
  // Only the poster and the claimer may see a claim; others get 404.
  return claim.claimer_id === ME_ID || item.owner_id === ME_ID ? claim : undefined
}

function textOrNull(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function filesFrom(form: FormData, field: string): File[] {
  return form.getAll(field).filter((v): v is File => v instanceof File && v.size > 0)
}

function fileUrl(file: File): string {
  // In the mock, uploaded photos are shown straight from the browser's memory.
  return URL.createObjectURL(file)
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

// ---------- Matching (fake but deterministic scores) ----------

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295 // 0..1
}

const round1 = (n: number) => Math.round(n * 10) / 10

function label(score: number): Match['label'] {
  if (score >= 80) return 'strong'
  if (score >= 60) return 'possible'
  return 'none'
}

/** Weighted average of the signals that exist (same idea as backend/app/ml/scoring.py). */
function combine(b: MatchBreakdown): number {
  const weights: [keyof MatchBreakdown, number][] = [
    ['image', 0.45],
    ['text', 0.25],
    ['category', 0.1],
    ['location', 0.1],
    ['time', 0.1],
  ]
  let total = 0
  let weightSum = 0
  for (const [key, weight] of weights) {
    const value = b[key]
    if (value !== null) {
      total += value * weight
      weightSum += weight
    }
  }
  return weightSum ? round1(total / weightSum) : 0
}

// ---------- Handlers ----------

export const handlers = [
  // ===== Profile =====
  http.get(`${API}/me`, ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    return HttpResponse.json(toProfile(me()))
  }),

  http.patch(`${API}/me`, async ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const body = (await request.json()) as { full_name?: string; phone_whatsapp?: string }
    const user = me()
    if (body.full_name !== undefined) {
      if (!body.full_name.trim()) return validationError(['body', 'full_name'], 'String should have at least 1 character')
      user.full_name = body.full_name.trim()
    }
    if (body.phone_whatsapp !== undefined) {
      let digits = body.phone_whatsapp.replace(/\D/g, '')
      if (digits.startsWith('00')) digits = digits.slice(2)
      else if (digits.startsWith('0')) digits = `60${digits.slice(1)}`
      if (!/^\d{8,15}$/.test(digits)) return error(422, 'Invalid WhatsApp number')
      user.phone_whatsapp = digits
    }
    return HttpResponse.json(toProfile(user))
  }),

  http.post(`${API}/me/avatar`, async ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) return validationError(['body', 'file'], 'Field required')
    if (file.size > 5 * 1024 * 1024) return error(413, 'File too large')
    const user = me()
    user.avatar_url = fileUrl(file)
    return HttpResponse.json(toProfile(user))
  }),

  http.get(`${API}/me/items`, ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const url = new URL(request.url)
    const type = url.searchParams.get('type')
    const status = url.searchParams.get('status')
    const rows = items
      .filter((i) => i.owner_id === ME_ID)
      .filter((i) => !type || i.type === type)
      .filter((i) => !status || i.status === status)
      .map(toItem)
    const page = paginate(rows, url)
    return page instanceof Response ? page : HttpResponse.json(page)
  }),

  // ===== Items =====
  http.get(`${API}/items`, async ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    await delay(300)
    const url = new URL(request.url)
    const type = url.searchParams.get('type')
    const category = url.searchParams.get('category')
    const status = url.searchParams.get('status') ?? 'open'
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    if (category && !(CATEGORY_VALUES as readonly string[]).includes(category))
      return validationError(['query', 'category'], 'Input should be a valid category')
    const terms = q.split(/\s+/).filter(Boolean).slice(0, 5)
    const rows = items
      .filter((i) => i.status === status)
      .filter((i) => !type || i.type === type)
      .filter((i) => !category || i.category === category)
      .filter((i) => {
        // Every word must appear in at least one text field (like the backend).
        const haystack = [i.title, i.brand, i.model, i.color, i.description, i.location_name].join(' ').toLowerCase()
        return terms.every((t) => haystack.includes(t))
      })
      .map(toItem)
    const page = paginate(rows, url)
    return page instanceof Response ? page : HttpResponse.json(page)
  }),

  http.get(`${API}/items/:id`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    await delay(250)
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    return HttpResponse.json(toItem(item))
  }),

  http.post(`${API}/items`, async ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    await delay(600)
    const form = await request.formData()
    const type = textOrNull(form.get('type'))
    const title = textOrNull(form.get('title'))
    const category = textOrNull(form.get('category'))
    const description = textOrNull(form.get('description'))
    const locationName = textOrNull(form.get('location_name'))
    const eventDate = textOrNull(form.get('event_date'))
    const verification = textOrNull(form.get('verification_question'))
    const images = filesFrom(form, 'images')

    const missing = Object.entries({ type, title, category, description, location_name: locationName, event_date: eventDate })
      .filter(([, value]) => !value)
      .map(([field]) => ({ loc: ['body', field], msg: 'Field required', type: 'missing' }))
    if (missing.length) return HttpResponse.json({ detail: missing }, { status: 422 })
    if (type !== 'lost' && type !== 'found') return validationError(['body', 'type'], "Input should be 'lost' or 'found'")
    if (!(CATEGORY_VALUES as readonly string[]).includes(category!))
      return validationError(['body', 'category'], 'Input should be a valid category')
    if (eventDate! > todayIso()) return error(422, 'event_date cannot be in the future')
    if (type === 'found' && images.length === 0) return error(422, 'Found items need at least one photo')
    if (type === 'found' && !verification) return error(422, 'Found items need a verification question')
    if (images.length > MAX_IMAGES) return error(422, `At most ${MAX_IMAGES} images`)
    if (images.some((f) => f.size > 5 * 1024 * 1024)) return error(413, 'File too large')

    const lat = textOrNull(form.get('latitude'))
    const lng = textOrNull(form.get('longitude'))
    const now = new Date().toISOString()
    const row: MockItem = {
      id: uuid(),
      owner_id: ME_ID,
      type,
      title: title!,
      category: category!,
      brand: textOrNull(form.get('brand')),
      model: textOrNull(form.get('model')),
      color: textOrNull(form.get('color')),
      description: description!,
      location_name: locationName!,
      latitude: lat ? Number(lat) : null,
      longitude: lng ? Number(lng) : null,
      event_date: eventDate!,
      verification_question: verification,
      private_details: textOrNull(form.get('private_details')),
      status: 'open',
      images: images.map((f) => ({ id: uuid(), url: fileUrl(f) })),
      created_at: now,
      updated_at: now,
    }
    items.unshift(row)
    return HttpResponse.json(toItem(row), { status: 201 })
  }),

  http.patch(`${API}/items/:id`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    if (item.owner_id !== ME_ID) return error(403, 'Only the poster can change this item')
    const body = (await request.json()) as Record<string, unknown>
    const required = ['title', 'category', 'description', 'location_name', 'event_date']
    for (const field of required) {
      if (field in body && (body[field] === null || String(body[field]).trim() === ''))
        return error(422, `${field} cannot be empty`)
    }
    if (typeof body.event_date === 'string' && body.event_date > todayIso())
      return error(422, 'event_date cannot be in the future')
    if (body.status === 'open' && item.status === 'claimed') return error(409, 'This item has an approved claim')
    if (body.status !== undefined && body.status !== 'open' && body.status !== 'resolved')
      return validationError(['body', 'status'], "Input should be 'open' or 'resolved'")

    const editable = [
      'title', 'category', 'brand', 'model', 'color', 'description', 'location_name',
      'latitude', 'longitude', 'event_date', 'verification_question', 'private_details', 'status',
    ] as const
    const target = item as unknown as Record<string, unknown>
    for (const field of editable) {
      if (!(field in body)) continue
      const value = body[field]
      target[field] = typeof value === 'string' ? value.trim() || null : value
    }
    item.updated_at = new Date().toISOString()
    return HttpResponse.json(toItem(item))
  }),

  http.post(`${API}/items/:id/images`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    if (item.owner_id !== ME_ID) return error(403, 'Only the poster can change this item')
    const files = filesFrom(await request.formData(), 'images')
    if (files.length === 0) return error(422, 'No images uploaded')
    if (item.images.length + files.length > MAX_IMAGES) return error(422, `At most ${MAX_IMAGES} images per item`)
    item.images.push(...files.map((f) => ({ id: uuid(), url: fileUrl(f) })))
    item.updated_at = new Date().toISOString()
    return HttpResponse.json(toItem(item))
  }),

  http.delete(`${API}/items/:id/images/:imageId`, ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    if (item.owner_id !== ME_ID) return error(403, 'Only the poster can change this item')
    const index = item.images.findIndex((img) => img.id === params.imageId)
    if (index === -1) return error(404, 'Image not found')
    if (item.type === 'found' && item.images.length <= 1) return error(409, 'Found items need at least one photo')
    item.images.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.delete(`${API}/items/:id`, ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const index = items.findIndex((i) => i.id === params.id)
    if (index === -1) return error(404, 'Item not found')
    if (items[index].owner_id !== ME_ID) return error(403, 'Only the poster can delete this item')
    const [removed] = items.splice(index, 1)
    for (let i = claims.length - 1; i >= 0; i--) if (claims[i].item_id === removed.id) claims.splice(i, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  // ===== Matching =====
  http.post(`${API}/match/image`, async ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const form = await request.formData()
    const image = form.get('image')
    const type = textOrNull(form.get('type'))
    const category = textOrNull(form.get('category'))
    const q = textOrNull(form.get('q'))
    const showAll = textOrNull(form.get('show_all')) === 'true'
    if (!(image instanceof File) || image.size === 0) return validationError(['body', 'image'], 'Field required')
    if (type !== 'lost' && type !== 'found') return validationError(['body', 'type'], "Input should be 'lost' or 'found'")

    await delay(500 + Math.random() * 1000) // matching takes a moment (Section 10)

    const seed = `${image.name}-${image.size}`
    const candidates = items.filter((i) => i.type === type && i.status === 'open' && i.owner_id !== ME_ID)
    let results: Match[] = candidates.map((row) => {
      const h = hash(seed + row.id)
      const breakdown: MatchBreakdown = {
        image: round1(25 + h * 70),
        text: q ? round1(30 + hash(q + row.id) * 65) : null,
        category: category ? (row.category === category ? 100 : 0) : null,
        location: null, // the scan page has no location or date
        time: null,
      }
      const score = combine(breakdown)
      return { item: toItem(row), score, label: label(score), breakdown }
    })
    results.sort((a, b) => b.score - a.score)
    // Make sure the demo always shows one convincing match.
    if (results[0] && results[0].score < 80) {
      results[0].breakdown.image = 88.4
      results[0].score = combine(results[0].breakdown)
      results[0].label = label(results[0].score)
      results.sort((a, b) => b.score - a.score)
    }
    results = showAll ? results.slice(0, 10) : results.filter((r) => r.score >= 60).slice(0, 20)
    return HttpResponse.json(results)
  }),

  http.get(`${API}/items/:id/matches`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    if (item.owner_id !== ME_ID) return error(403, 'Only the poster can see matches for this item')
    await delay(700)
    const targetType = item.type === 'lost' ? 'found' : 'lost'
    const results: Match[] = items
      .filter((i) => i.type === targetType && i.status === 'open' && i.owner_id !== ME_ID)
      .map((row) => {
        const h = hash(item.id + row.id)
        const sameCategory = row.category === item.category
        const sameColor = !!row.color && row.color === item.color
        const breakdown: MatchBreakdown = {
          image: item.images.length && row.images.length ? round1((sameCategory ? 70 : 20) + h * 25) : null,
          text: round1((sameCategory ? 60 : 15) + (sameColor ? 20 : 0) + h * 15),
          category: sameCategory ? 100 : 0,
          location: round1(40 + hash(row.location_name + item.location_name) * 55),
          time: round1(60 + hash(row.event_date + item.event_date) * 40),
        }
        const score = combine(breakdown)
        return { item: toItem(row), score, label: label(score), breakdown }
      })
      .filter((m) => m.score >= 60)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
    return HttpResponse.json(results)
  }),

  // ===== Claims =====
  http.post(`${API}/items/:id/claims`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    await delay(500)
    const item = findItem(String(params.id))
    if (!item) return error(404, 'Item not found')
    const form = await request.formData()
    const answer = textOrNull(form.get('answer_text'))
    if (!answer) return validationError(['body', 'answer_text'], 'Field required')
    if (answer.length > 1000) return validationError(['body', 'answer_text'], 'String should have at most 1000 characters')
    if (item.owner_id === ME_ID) return error(400, 'You cannot claim your own item')
    if (item.status !== 'open') return error(409, 'This item is no longer open for claims')
    const mine = claims.filter((c) => c.item_id === item.id && c.claimer_id === ME_ID)
    if (mine.filter((c) => c.status === 'rejected').length >= 3) return error(429, 'Too many rejected claims on this item')
    if (mine.some((c) => c.status === 'pending')) return error(409, 'You already have a pending claim on this item')
    const proof = filesFrom(form, 'proof_image')[0]
    const row: MockClaim = {
      id: uuid(),
      item_id: item.id,
      claimer_id: ME_ID,
      answer_text: answer,
      proof_image_url: proof ? fileUrl(proof) : null,
      status: 'pending',
      created_at: new Date().toISOString(),
      reviewed_at: null,
    }
    claims.unshift(row)
    return HttpResponse.json(toClaim(row), { status: 201 })
  }),

  http.get(`${API}/claims/incoming`, ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const rows = claims
      .filter((c) => findItem(c.item_id)?.owner_id === ME_ID)
      .filter((c) => !status || c.status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(toClaim)
    const page = paginate(rows, url)
    return page instanceof Response ? page : HttpResponse.json(page)
  }),

  http.get(`${API}/claims/outgoing`, ({ request }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const rows = claims
      .filter((c) => c.claimer_id === ME_ID)
      .filter((c) => !status || c.status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(toClaim)
    const page = paginate(rows, url)
    return page instanceof Response ? page : HttpResponse.json(page)
  }),

  http.get(`${API}/claims/:id`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    await delay(250)
    const claim = findClaimForParty(String(params.id))
    if (!claim) return error(404, 'Claim not found')
    return HttpResponse.json(toClaim(claim))
  }),

  http.patch(`${API}/claims/:id`, async ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const claim = findClaimForParty(String(params.id))
    if (!claim) return error(404, 'Claim not found')
    const item = findItem(claim.item_id)!
    if (item.owner_id !== ME_ID) return error(403, 'Only the poster can review this claim')
    const body = (await request.json()) as { status?: string }
    if (body.status !== 'approved' && body.status !== 'rejected')
      return validationError(['body', 'status'], "Input should be 'approved' or 'rejected'")
    if (claim.status !== 'pending') return error(409, 'This claim has already been reviewed')
    const now = new Date().toISOString()
    if (body.status === 'approved') {
      if (item.status !== 'open') return error(409, 'This item is no longer open for claims')
      item.status = 'claimed'
      for (const other of claims) {
        if (other.item_id === item.id && other.id !== claim.id && other.status === 'pending') {
          other.status = 'rejected'
          other.reviewed_at = now
        }
      }
    }
    claim.status = body.status
    claim.reviewed_at = now
    return HttpResponse.json(toClaim(claim))
  }),

  http.get(`${API}/claims/:id/contact`, ({ request, params }) => {
    if (!isAuthorised(request)) return notAuthenticated()
    const claim = findClaimForParty(String(params.id))
    if (!claim) return error(404, 'Claim not found')
    if (claim.status !== 'approved') return error(403, 'Contact details are shared only after the claim is approved')
    const item = findItem(claim.item_id)!
    const other = userById(claim.claimer_id === ME_ID ? item.owner_id : claim.claimer_id)
    const contact: Contact = { full_name: other.full_name, email: other.email, phone_whatsapp: other.phone_whatsapp }
    return HttpResponse.json(contact)
  }),
]
